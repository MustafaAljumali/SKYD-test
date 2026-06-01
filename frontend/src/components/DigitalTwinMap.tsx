import React, { useState, useRef, useEffect } from 'react';
import { 
  Layers, 
  Compass, 
  Thermometer, 
  ChevronRight, 
  Droplets, 
  Sparkles,
  Info,
  MapPin,
  CheckCircle,
  Clock,
  Scan,
  AlertTriangle,
  RefreshCw,
  User
} from 'lucide-react';

interface DigitalTwinMapProps {
  isAr: boolean;
  onClose?: () => void;
  savedGeoJSON?: any;
}

interface SimulatedTree {
  id: number;
  x: number; // grid relative x (0 to 100)
  y: number; // grid relative y (0 to 100)
  nameAr: string;
  nameEn: string;
  speciesAr: string;
  speciesEn: string;
  area: number; // in sqm (canopy area)
  lat: number;
  lng: number;
  temp: number;
  health: number; // 0 to 100
  condition: 'green' | 'yellow' | 'red';
  issueAr?: string;
  issueEn?: string;
}

// Ray-casting algorithm to verify if coordinates lie inside the GPS geofence polygon
function isPointInPolygon(pt: [number, number], polygon: [number, number][]) {
  const x = pt[0], y = pt[1];
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0], yi = polygon[i][1];
    const xj = polygon[j][0], yj = polygon[j][1];
    const intersect = ((yi > y) !== (yj > y))
        && (x < (xj - xi) * (y - yi) / (yj - yi || 0.0001) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function DigitalTwinMap({ isAr, onClose, savedGeoJSON }: DigitalTwinMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Split ratio between thermal (left) and satellite (right)
  const [splitRatio, setSplitRatio] = useState<number>(0.5);
  const [isSliding, setIsSliding] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'split' | 'satellite' | 'thermal'>('split');
  const [activeFarm, setActiveFarm] = useState<'mansour' | 'furat'>('mansour');
  
  // Custom layer toggles
  const [showTerrain3D, setShowTerrain3D] = useState<boolean>(true);
  const [showThermalMap, setShowThermalMap] = useState<boolean>(true);
  const [showWaterFlow, setShowWaterFlow] = useState<boolean>(true);
  const [showLeafSensors, setShowLeafSensors] = useState<boolean>(true);

  // Zoom and pan options (farmer friendly)
  const [zoom, setZoom] = useState<number>(1.25);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Drone scanning simulator
  const [isDroneScanning, setIsDroneScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanPhase, setScanPhase] = useState<string>('');
  const [scanReport, setScanReport] = useState<{
    totalTrees: number;
    healthyCount: number;
    interventionCount: number;
    damagedCount: number;
  } | null>(null);

  // Selected item telemetry panel
  const [selectedItem, setSelectedItem] = useState<{
    id: number;
    nameAr: string;
    nameEn: string;
    speciesAr: string;
    speciesEn: string;
    lat: number;
    lng: number;
    area: number;
    temp: number;
    health: number;
    condition: 'green' | 'yellow' | 'red';
    issueAr?: string;
    issueEn?: string;
  } | null>(null);

  // Mouse tracking for drag/slide
  const mousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Default coordinate path for geofence if none has been drawn by the farmer
  const defaultCoords: [number, number][] = [
    [43.4150, 33.4220],
    [43.4350, 33.4240],
    [43.4380, 33.4380],
    [43.4180, 33.4360],
    [43.4150, 33.4220]
  ];

  // Extract custom GPS coordinates
  const polygonCoords = React.useMemo(() => {
    if (!savedGeoJSON) return defaultCoords;
    try {
      const geom = savedGeoJSON.geometry || savedGeoJSON;
      if (geom && geom.coordinates && geom.coordinates[0]) {
        const ring = geom.coordinates[0];
        if (Array.isArray(ring) && ring.length >= 3) {
          return ring.map(pt => [pt[0], pt[1]] as [number, number]);
        }
      }
    } catch (e) {
      console.error("Error reading savedGeoJSON in DigitalTwinMap", e);
    }
    return defaultCoords;
  }, [savedGeoJSON]);

  // Compute geofence bounding boxes and center references
  const bounds = React.useMemo(() => {
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    polygonCoords.forEach(([lng, lat]) => {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    });
    if (minLng === Infinity || maxLng === -Infinity) {
      minLng = defaultCoords[0][0]; maxLng = defaultCoords[2][0];
      minLat = defaultCoords[0][1]; maxLat = defaultCoords[2][1];
    }
    return {
      centerLng: (minLng + maxLng) / 2,
      centerLat: (minLat + maxLat) / 2,
      diffLng: maxLng - minLng || 0.01,
      diffLat: maxLat - minLat || 0.01
    };
  }, [polygonCoords]);

  // GENERATE STABLE VEGETATION CLUSTERS STRETCHED DIRECTLY INSIDE THE CUSTOM GPS GEOM!
  const treesList = React.useMemo<SimulatedTree[]>(() => {
    const trees: SimulatedTree[] = [];
    const speciesData = [
      { nameAr: 'نخلة تمر خلاص', nameEn: 'Khalas Date Palm', speciesAr: 'فصيلة النخيل الأنيقة', speciesEn: 'Arecaceae Phoenix' },
      { nameAr: 'شجرة زيتون صورية', nameEn: 'Souri Olive Tree', speciesAr: 'الزيتونيات المعمرة', speciesEn: 'Olea Europaea' },
      { nameAr: 'شجرة رمان الفرات المائي', nameEn: 'Euphrates Pomegranate', speciesAr: 'الرمانيات النهرية', speciesEn: 'Punica Granatum' },
      { nameAr: 'شجرة تين بري قديمة', nameEn: 'Wild Fig Shrub', speciesAr: 'الفواكه البرية وسهلة السقي', speciesEn: 'Ficus Carica' }
    ];

    // Seeded random number generator for stability across renders
    let seed = 125;
    const stableRand = () => {
      const x = Math.sin(seed++) * 10000;
      return x - Math.floor(x);
    };

    // Grab bounds bounding coordinates
    const minLng = Math.min(...polygonCoords.map(pt => pt[0]));
    const maxLng = Math.max(...polygonCoords.map(pt => pt[0]));
    const minLat = Math.min(...polygonCoords.map(pt => pt[1]));
    const maxLat = Math.max(...polygonCoords.map(pt => pt[1]));

    let attempts = 0;
    while (trees.length < 14 && attempts < 400) {
      attempts++;
      const candidateLng = minLng + stableRand() * (maxLng - minLng);
      const candidateLat = minLat + stableRand() * (maxLat - minLat);

      // Check if coordinates fall inside the defined GPS boundary polygon
      if (isPointInPolygon([candidateLng, candidateLat], polygonCoords)) {
        // Calculate stable relative coordinates from center
        const x = ((candidateLng - bounds.centerLng) / (bounds.diffLng || 0.01)) * 50 + 50;
        const y = ((candidateLat - bounds.centerLat) / (bounds.diffLat || 0.01)) * 50 + 50;

        const specIdx = Math.floor(stableRand() * speciesData.length);
        const spec = speciesData[specIdx];

        // Layout indicators matching: Natural Green, Warning Yellow, Infected Red
        let condition: 'green' | 'yellow' | 'red' = 'green';
        let health = 88 + Math.floor(stableRand() * 12);
        let temp = 26 + stableRand() * 5;
        let issueAr: string | undefined;
        let issueEn: string | undefined;

        const rollFactor = stableRand();
        if (rollFactor < 0.12) {
          // Affected Red area (diagnosed problem)
          condition = 'red';
          health = 32 + Math.floor(stableRand() * 20);
          temp = 41.5 + stableRand() * 4;
          if (specIdx === 0) {
            issueAr = 'إصابة حرجة بآفة سوسة النخيل الحمراء النشطة';
            issueEn = 'Highly critical Red Palm Weevil insect infestation';
          } else if (specIdx === 1) {
            issueAr = 'جفاف جذري حاد ومرض ذبول الزيتون السريع (Xylella)';
            issueEn = 'Aggressive olive quick decline syndrome - Root dehydration';
          } else {
            issueAr = 'تلف المظلة الورقية إثر تعفن فطر الكولا البني';
            issueEn = 'Foliage necrosis by organic fungal brown cola rot';
          }
        } else if (rollFactor < 0.38) {
          // Warning Yellow area requiring care
          condition = 'yellow';
          health = 65 + Math.floor(stableRand() * 18);
          temp = 33.8 + stableRand() * 4;
          if (specIdx === 2) {
            issueAr = 'نقص المغذيات النيتروجينية بالنيتروجين والفسفور بالتربة';
            issueEn = 'Soil macro-nutrient nitrogen & phosphorus deficiency';
          } else {
            issueAr = 'إجهاد مائي مبكر جراء تبخر مياه الري شتاءً';
            issueEn = 'Mild moisture depletion, requires immediate irrigation review';
          }
        }

        trees.push({
          id: trees.length + 1,
          x,
          y,
          nameAr: `${spec.nameAr} #${trees.length + 1}`,
          nameEn: `${spec.nameEn} #${trees.length + 1}`,
          speciesAr: spec.speciesAr,
          speciesEn: spec.speciesEn,
          area: parseFloat((9.2 + stableRand() * 11).toFixed(1)),
          lat: candidateLat,
          lng: candidateLng,
          temp: parseFloat(temp.toFixed(1)),
          health,
          condition,
          issueAr,
          issueEn
        });
      }
    }

    // Secondary backup generation fallback
    if (trees.length === 0) {
      polygonCoords.forEach((pt, idx) => {
        if (idx < 5) {
          trees.push({
            id: idx + 1,
            x: 50 + (idx - 2) * 15,
            y: 50 + (idx % 2 === 0 ? 12 : -12),
            nameAr: `نخلة خلاص نموذجية #${idx + 1}`,
            nameEn: `Standard Palm #${idx + 1}`,
            speciesAr: 'فصيلة النخيل الأنيقة',
            speciesEn: 'Arecaceae Phoenix',
            area: 12.8,
            lat: pt[1],
            lng: pt[0],
            temp: idx === 3 ? 42.1 : 28.2,
            health: idx === 3 ? 34 : 94,
            condition: idx === 3 ? 'red' : 'green',
            issueAr: idx === 3 ? 'نقص النيتروجين والفسفور الحاد بالتربة الطينية' : undefined,
            issueEn: idx === 3 ? 'Acute nitrogen deficiency in waterlogged clay' : undefined
          });
        }
      });
    }

    return trees;
  }, [polygonCoords, bounds]);

  // Handle UAV Recalibration scans
  const executeDroneScan = () => {
    if (isDroneScanning) return;
    setIsDroneScanning(true);
    setScanProgress(0);
    setScanReport(null);
  };

  useEffect(() => {
    if (!isDroneScanning) return;
    const interval = setInterval(() => {
      setScanProgress(prev => {
        const next = prev + 5;
        if (next >= 100) {
          clearInterval(interval);
          setIsDroneScanning(false);
          setScanReport({
            totalTrees: treesList.length,
            healthyCount: treesList.filter(t => t.condition === 'green').length,
            interventionCount: treesList.filter(t => t.condition === 'yellow').length,
            damagedCount: treesList.filter(t => t.condition === 'red').length
          });
          return 100;
        }
        return next;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [isDroneScanning, treesList]);

  useEffect(() => {
    if (!isDroneScanning) return;
    if (scanProgress < 25) {
      setScanPhase(isAr ? '📡 جاري فحص الرنين وتحديد النقاط المساحية للحدود الجغرافية بالتفصيل...' : '📡 Inspecting spectral resonance & GPS geofence ring coordinates...');
    } else if (scanProgress < 55) {
      setScanPhase(isAr ? '🛸 الدرون يبدأ بالتحليق النشط... فحص تركيز أصباغ المحاصيل الكلوروفيلية كهرومغناطيسياً...' : '🛸 UAV active. Scanning photosynthetic agricultural dye absorption...');
    } else if (scanProgress < 85) {
      setScanPhase(isAr ? '🩺 تفحص أوراق النخيل وكشف سوسة النخيل الحمراء المحتملة حرارياً...' : '🩺 Scanning coconut canopies for thermal signatures of insect activity...');
    } else {
      setScanPhase(isAr ? '💾 تحديث لوحة التحكم السحابية وحفظ نقاط الإحداثيات المصابة فورا...' : '💾 Saving telemetry diagnoses to state registry ...');
    }
  }, [scanProgress, isAr, isDroneScanning]);

  // Main Canvas Rendering - Rendering strictly aligned within GPS polygon coords
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    // Helper to translate GPS [lng, lat] coordinate to canvas coordinate space
    const projectCoordinate = (lng: number, lat: number, centerX: number, centerY: number, w: number, h: number) => {
      // Map back to relative scale centered in bounding box
      const relX = (lng - bounds.centerLng) / (bounds.diffLng * 1.2 || 0.01);
      const relY = (lat - bounds.centerLat) / (bounds.diffLat * 1.2 || 0.01);
      
      const px = centerX + relX * w * 0.85 * zoom;
      const py = centerY + relY * h * 0.85 * zoom;
      return { x: px, y: py };
    };

    // Trace the exact GPS geofence boundary path on the canvas context
    const traceGeofencePath = (centerX: number, centerY: number, w: number, h: number) => {
      ctx.beginPath();
      polygonCoords.forEach(([lng, lat], index) => {
        const p = projectCoordinate(lng, lat, centerX, centerY, w, h);
        if (index === 0) {
          ctx.moveTo(p.x, p.y);
        } else {
          ctx.lineTo(p.x, p.y);
        }
      });
      ctx.closePath();
    };

    const drawMapAndFilters = () => {
      const w = canvas.width;
      const h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      // Coordinates after pan and zoom adjustments
      const centerX = w / 2 + pan.x;
      const centerY = h / 2 + pan.y;

      // Choose split boundary X
      let currentSplit = splitRatio;
      if (viewMode === 'satellite') currentSplit = 0;
      if (viewMode === 'thermal') currentSplit = 1;
      const splitX = w * currentSplit;

      // 1. Helper function for compiling Standard Satellite side
      const drawSatelliteSide = (clipX: number, clipW: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, 0, clipW, h);
        ctx.clip();

        // Background terrain representing the surrounding Iraqi dry soils (no floating blue/grey void!)
        ctx.fillStyle = '#22150a'; // beautiful dark sandstone country sand
        ctx.fillRect(0, 0, w, h);

        // Draw faint topographical contour paths outside the farm to give real depth
        if (showTerrain3D) {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.05)';
          ctx.lineWidth = 1.5;
          for (let radius = 60; radius < w * 1.5; radius += 55) {
            ctx.beginPath();
            ctx.arc(centerX - 80, centerY + 50, radius * zoom, 0, 2 * Math.PI);
            ctx.stroke();
          }
        }

        // ================= CLIP AND PAINT INSIDE THE REGISTERED GPS BOUNDARY =================
        ctx.save();
        traceGeofencePath(centerX, centerY, w, h);
        // Clean loam base background inside the geofence
        ctx.fillStyle = '#172711'; // lush wet soil floor
        ctx.fill();
        
        ctx.clip(); // All further details represent the farm inside the GPS ring!

        // Crop Beds: paint parallel irrigation rows to mimic modern groves
        ctx.strokeStyle = '#2d5423';
        ctx.lineWidth = 3.5 * zoom;
        for (let ix = -300 * zoom; ix < 300 * zoom; ix += 25 * zoom) {
          ctx.beginPath();
          ctx.moveTo(centerX + ix, centerY - 400 * zoom);
          ctx.lineTo(centerX + ix + 50 * zoom, centerY + 400 * zoom);
          ctx.stroke();
        }

        // Parallel rows layer of young crop plants (natural vegetation)
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 1.5 * zoom;
        for (let ix = -300 * zoom; ix < 300 * zoom; ix += 25 * zoom) {
          ctx.beginPath();
          ctx.moveTo(centerX + ix + 2 * zoom, centerY - 400 * zoom);
          ctx.lineTo(centerX + ix + 52 * zoom, centerY + 400 * zoom);
          ctx.stroke();
        }

        // River channel flowing inside the GPS geofence (Euphrates tributary canal)
        if (showWaterFlow) {
          ctx.beginPath();
          // Draw horizontal blue flowing river stream
          polygonCoords.forEach(([lng, lat], index) => {
            const p = projectCoordinate(lng, lat, centerX, centerY, w, h);
            if (index === 0) ctx.moveTo(p.x, p.y);
            else if (index === Math.floor(polygonCoords.length / 2)) {
              // center curve anchor
              ctx.quadraticCurveTo(p.x, p.y, p.x + 30 * zoom, p.y + 40 * zoom);
            }
          });
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.6)';
          ctx.lineWidth = 18 * zoom;
          ctx.lineCap = 'round';
          ctx.stroke();

          // River water stream Core flow
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.lineWidth = 4 * zoom;
          ctx.stroke();
        }

        ctx.restore(); // Exits the GPS clip

        // Paint the glowing high-tech GPS geofence borders on top of map
        ctx.save();
        traceGeofencePath(centerX, centerY, w, h);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)'; // Green active GPS
        ctx.lineWidth = 2 * zoom;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.03)';
        ctx.fill();
        ctx.setLineDash([]);
        ctx.restore();

        // 3. Render natural palm/olive trees inside standard view
        treesList.forEach(t => {
          const pt = projectCoordinate(t.lng, t.lat, centerX, centerY, w, h);
          const tRadius = 11 * zoom;

          // Subtle shadow projection underneath
          ctx.beginPath();
          ctx.arc(pt.x + 2 * zoom, pt.y + 3 * zoom, tRadius, 0, 2 * Math.PI);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
          ctx.fill();

          // Layer 1 tree canopy - Dark pine forest base
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, tRadius, 0, 2 * Math.PI);
          ctx.fillStyle = '#064e3b';
          ctx.fill();

          // Layer 2 tree canopy - Mid green chlorophyll
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 1.5 * zoom, tRadius * 0.75, 0, 2 * Math.PI);
          ctx.fillStyle = '#10b981';
          ctx.fill();

          // Layer 3 tree canopy - Sunlight crown
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - 3 * zoom, tRadius * 0.45, 0, 2 * Math.PI);
          ctx.fillStyle = '#34d399';
          ctx.fill();

          // Simple wooden trunk
          ctx.fillStyle = '#542d0c';
          ctx.fillRect(pt.x - 1.5 * zoom, pt.y, 3 * zoom, 4 * zoom);

          // Render small indicator markers directly above crowns
          if (showLeafSensors) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y - 3.5 * zoom, 2.5 * zoom, 0, 2 * Math.PI);
            ctx.fillStyle = t.condition === 'green' ? '#10b981' : t.condition === 'yellow' ? '#f59e0b' : '#ef4444';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        });

        ctx.restore();
      };

      // 2. Helper function to render spectrophotometric Heat map
      // "Regarding the heat map, it should be taken from the boundaries of the defined map by GPS"
      const drawThermalSide = (clipX: number, clipW: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, 0, clipW, h);
        ctx.clip();

        // Background soil outside the geofence - representation of cooler, dark, deep thermal space at night/dry
        ctx.fillStyle = '#080112'; // cool midnight violet-black spectrum
        ctx.fillRect(0, 0, w, h);

        // Faint electromagnetic thermal grids
        if (showTerrain3D) {
          ctx.strokeStyle = 'rgba(124, 58, 237, 0.06)';
          ctx.lineWidth = 1;
          const spacing = 40 * zoom;
          const offsetGridX = pan.x % spacing;
          const offsetGridY = pan.y % spacing;
          for (let gx = offsetGridX; gx < w; gx += spacing) {
            ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
          }
          for (let gy = offsetGridY; gy < h; gy += spacing) {
            ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
          }
        }

        // ================= CLIP AND PAINT INSIDE THE EXACT REGISTERED GPS BOUNDARY =================
        ctx.save();
        traceGeofencePath(centerX, centerY, w, h);
        // Cool background loam soil thermal representation (cool violet matrix)
        ctx.fillStyle = '#0e0524'; 
        ctx.fill();
        
        ctx.clip(); // Restrict thermal colors exactly to the farmer's GPS boundary shape!

        // Draw multiple glowing spectrophotometric colored heat zones within the GPS boundary constraints
        // Warm/Cold soil structures (using specialized agricultural dye spectrum)
        treesList.forEach(t => {
          const pt = projectCoordinate(t.lng, t.lat, centerX, centerY, w, h);
          const heatRad = 45 * zoom;

          // Radial temperature emission gradient simulating FLIR imaging
          const radGrad = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, heatRad);
          if (t.condition === 'green') {
            // Cool healthy leaves (Green dye spectrum)
            radGrad.addColorStop(0, 'rgba(16, 185, 129, 0.4)');
            radGrad.addColorStop(0.5, 'rgba(4, 120, 87, 0.15)');
            radGrad.addColorStop(1, 'rgba(8, 1, 18, 0.0)');
          } else if (t.condition === 'yellow') {
            // Warm drying leaves (Yellow dye spectrum)
            radGrad.addColorStop(0, 'rgba(234, 179, 8, 0.45)');
            radGrad.addColorStop(0.5, 'rgba(180, 83, 9, 0.18)');
            radGrad.addColorStop(1, 'rgba(8, 1, 18, 0.0)');
          } else {
            // Severe hot spots indicating infestation/infection (Red dye spectrum)
            radGrad.addColorStop(0, 'rgba(239, 68, 68, 0.65)');
            radGrad.addColorStop(0.4, 'rgba(185, 28, 28, 0.25)');
            radGrad.addColorStop(1.0, 'rgba(8, 1, 18, 0.0)');
          }
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, heatRad, 0, 2 * Math.PI);
          ctx.fillStyle = radGrad;
          ctx.fill();
        });

        // Overlay River water stream - cooling down the surrounding soil (deep midnight indigo on thermal)
        if (showWaterFlow) {
          ctx.beginPath();
          polygonCoords.forEach(([lng, lat], index) => {
            const p = projectCoordinate(lng, lat, centerX, centerY, w, h);
            if (index === 0) ctx.moveTo(p.x, p.y);
            else if (index === Math.floor(polygonCoords.length / 2)) {
              ctx.quadraticCurveTo(p.x, p.y, p.x + 30 * zoom, p.y + 40 * zoom);
            }
          });
          ctx.strokeStyle = '#020015'; // absolute cold spectrum channel
          ctx.lineWidth = 14 * zoom;
          ctx.stroke();
        }

        ctx.restore(); // Exits the GPS Clip for thermal coloring

        // Paint the glowing magenta/orange active thermal GPS border lines
        ctx.save();
        traceGeofencePath(centerX, centerY, w, h);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)'; // FLIR active threshold line (Pinkish/Red)
        ctx.lineWidth = 2 * zoom;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.fillStyle = 'rgba(244, 63, 94, 0.02)';
        ctx.fill();
        ctx.setLineDash([]);
        ctx.restore();

        // 3. Render Thermal crown tags representing agricultural health
        treesList.forEach(t => {
          const pt = projectCoordinate(t.lng, t.lat, centerX, centerY, w, h);
          const tRadius = 11 * zoom;

          // Glowing heat crown
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, tRadius, 0, 2 * Math.PI);
          if (t.condition === 'green') {
            ctx.fillStyle = '#012e1f'; // dark green cool base
          } else if (t.condition === 'yellow') {
            ctx.fillStyle = '#3f2104'; // yellow/amber warm base
          } else {
            ctx.fillStyle = '#5c0618'; // hot red inflamed base
          }
          ctx.fill();

          ctx.beginPath();
          ctx.arc(pt.x, pt.y, tRadius * 0.7, 0, 2 * Math.PI);
          if (t.condition === 'green') {
            ctx.fillStyle = '#059669'; // Green crop dye index
          } else if (t.condition === 'yellow') {
            ctx.fillStyle = '#ca8a04'; // Amber crop dye index
          } else {
            ctx.fillStyle = '#dc2626'; // Hot red dye infestation
          }
          ctx.fill();

          // Core sensor light spot
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 2 * zoom, 0, 2 * Math.PI);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        });

        ctx.restore();
      };

      // RENDER COMBINED SPECTRAL VIEWS
      if (viewMode === 'split') {
        drawThermalSide(0, splitX);
        drawSatelliteSide(splitX, w - splitX);

        // Divider handle
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(splitX, h / 2, 20, 0, 2 * Math.PI);
        ctx.fillStyle = '#10b981';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('◀ ▶', splitX, h / 2);
      } else if (viewMode === 'satellite') {
        drawSatelliteSide(0, w);
      } else {
        drawThermalSide(0, w);
      }

      // UAV Scanner projection overlay
      if (isDroneScanning) {
        const lineY = (scanProgress / 100) * h;
        const scanGrad = ctx.createLinearGradient(0, lineY - 25, 0, lineY);
        scanGrad.addColorStop(0, 'rgba(16, 185, 129, 0.0)');
        scanGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.18)');
        scanGrad.addColorStop(1, 'rgba(16, 185, 129, 0.45)');

        ctx.fillStyle = scanGrad;
        ctx.fillRect(0, lineY - 25, w, 25);

        ctx.beginPath();
        ctx.moveTo(0, lineY);
        ctx.lineTo(w, lineY);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // UAV Icon movement
        const droneX = w / 2 + Math.sin(scanProgress * 0.1) * w * 0.3;
        ctx.beginPath();
        ctx.arc(droneX, lineY, 9, 0, 2 * Math.PI);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('UAV BROADCASTING', droneX, lineY - 14);
      }

      // Render alert markers persistent over RED trees
      treesList.forEach(t => {
        const pt = projectCoordinate(t.lng, t.lat, centerX, centerY, w, h);

        if (t.condition === 'red') {
          // Ambient pulse outline
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 16 * zoom, 0, 2 * Math.PI);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Flashing warning flag for the novice farmer
          ctx.fillStyle = 'rgba(185, 28, 28, 0.95)';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;

          const activeTxt = isAr ? '⚠️ غطاء مصاب' : '⚠️ Canopy Pest';
          ctx.font = 'bold 8px sans-serif';
          const txtW = ctx.measureText(activeTxt).width + 12;

          ctx.beginPath();
          const tagH = 14;
          const tagX = pt.x - txtW / 2;
          const tagY = pt.y + 11 * zoom;
          ctx.roundRect ? ctx.roundRect(tagX, tagY, txtW, tagH, 4) : ctx.rect(tagX, tagY, txtW, tagH);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(activeTxt, pt.x, tagY + 10);
        }

        // Active highlighted circle outline
        if (selectedItem && selectedItem.id === t.id) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 19 * zoom, 0, 2 * Math.PI);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });

      // Quick environmental label index overlay
      ctx.save();
      const tagX = centerX + (0.15 * w * zoom);
      const tagY = centerY + (0.05 * h * zoom);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1;
      const tagW = isAr ? 100 : 110;
      ctx.roundRect ? ctx.roundRect(tagX - tagW/2, tagY - 24, tagW, 17, 4) : ctx.rect(tagX - tagW/2, tagY - 24, tagW, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isAr ? 'حساس رطوبة التربة' : 'Soil Moisture Port', tagX, tagY - 13);
      ctx.restore();

      animId = requestAnimationFrame(drawMapAndFilters);
    };

    drawMapAndFilters();

    return () => cancelAnimationFrame(animId);
  }, [viewMode, splitRatio, zoom, pan, treesList, showWaterFlow, showLeafSensors, isDroneScanning, scanProgress, isAr, selectedItem, polygonCoords, bounds, showTerrain3D, showThermalMap]);

  // Click / Drag mouse gestures directly mapped to canvas coordinates
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = x * scaleX;
    const my = y * scaleY;
    mousePosRef.current = { x: mx, y: my };

    if (isSliding) {
      const activeRatio = Math.max(0, Math.min(1, mx / canvas.width));
      setSplitRatio(activeRatio);
      return;
    }

    if (isPanning) {
      setPan({
        x: e.clientX - panStartRef.current.x,
        y: e.clientY - panStartRef.current.y
      });
      return;
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const mx = (e.clientX - rect.left) * scaleX;

    const splitBarX = canvas.width * splitRatio;
    if (viewMode === 'split' && Math.abs(mx - splitBarX) < 22) {
      setIsSliding(true);
      return;
    }

    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX - pan.x,
      y: e.clientY - pan.y
    };
  };

  const handleCanvasMouseUp = () => {
    setIsSliding(false);
    setIsPanning(false);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    // Detect if clicked inside tree coordinates space
    const centerX = canvas.width / 2 + pan.x;
    const centerY = canvas.height / 2 + pan.y;

    const projectCoordinate = (lng: number, lat: number) => {
      const relX = (lng - bounds.centerLng) / (bounds.diffLng * 1.2 || 0.01);
      const relY = (lat - bounds.centerLat) / (bounds.diffLat * 1.2 || 0.01);
      const px = centerX + relX * canvas.width * 0.85 * zoom;
      const py = centerY + relY * canvas.height * 0.85 * zoom;
      return { x: px, y: py };
    };

    let clicked: SimulatedTree | null = null;
    treesList.forEach(t => {
      const pt = projectCoordinate(t.lng, t.lat);
      const dist = Math.hypot(pt.x - mx, pt.y - my);
      if (dist < 18 * zoom) {
        clicked = t;
      }
    });

    if (clicked) {
      setSelectedItem(clicked);
    } else {
      // Default plot region clicked mapping coordinates
      const boundsLng = bounds.centerLng + ((mx - canvas.width / 2) / (canvas.width * zoom)) * bounds.diffLng;
      const boundsLat = bounds.centerLat + ((my - canvas.height / 2) / (canvas.height * zoom)) * bounds.diffLat;
      
      const distFromCenter = Math.hypot(mx - canvas.width/2, my - canvas.height/2);

      // Determine default sector
      let cellCondition: 'green' | 'yellow' | 'red' = 'green';
      let cNameAr = 'التربة الطينية النموذجية';
      let cNameEn = 'Alluvial Farm Soil Lot';
      let cIssueAr = 'التربة متوازنة الرطوبة والصبغات مبردة وصحية.';
      let cIssueEn = 'Optimal soil tilling lines, well irrigated palm area.';
      let cTemp = 28.2;
      let cHealth = 95;

      if (distFromCenter > 110 * zoom) {
        cellCondition = 'yellow';
        cNameAr = 'منطقة رعي المحيط الجانبية';
        cNameEn = 'Boundary Mud Lot';
        cIssueAr = 'بحاجة ري إضافي بسبب التعرية وجاذبية منحدر نهر الفرات.';
        cIssueEn = 'Soil moisture is slowly evaporating under direct summer exposure.';
        cTemp = 35.2;
        cHealth = 71;
      }

      setSelectedItem({
        id: 99,
        nameAr: cNameAr,
        nameEn: cNameEn,
        speciesAr: isAr ? 'طمي نهر الفرات النشط' : 'Alluvial Soil Lot',
        speciesEn: 'Irrigated Saturated Matrix',
        lat: boundsLat,
        lng: boundsLng,
        area: parseFloat((16.4 + (distFromCenter % 8)).toFixed(1)),
        temp: cTemp,
        health: cHealth,
        condition: cellCondition,
        issueAr: cIssueAr,
        issueEn: cIssueEn
      });
    }
  };

  return (
    <div className="space-y-6 text-black animate-fade-in font-sans">
      
      {/* ================= HEADER SECTION (ASF-Iraq | Digital Twin Dashboard style) ================= */}
      <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl text-white shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-600 rounded-full blur-[100px] opacity-10 pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="p-1 px-2.5 bg-emerald-600 hover:bg-emerald-500 font-extrabold text-[10px] tracking-widest rounded-lg flex items-center gap-1">
                <Scan className="w-3.5 h-3.5" />
                SKY-D DRONE UAV
              </span>
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                {isAr ? 'قضاء الأنبار - جمهورية العراق' : 'Al-Anbar District - Republic of Iraq'}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black mt-1 flex items-center gap-2 tracking-tight">
              {isAr ? 'لوحة تحكم فحص الطيف والصبغات الزراعية والحرارة' : 'Multi-Spectral & Health Overlay Dashboard'}
            </h1>
            <p className="text-xs text-slate-400 font-medium max-w-xl">
              {isAr 
                ? 'فحص المظلة الخضرية ومقارنة مزارع النخيل والزيتون باستيراد أطياف الصبغية الزراعية الذكية. الألوان معيارية ومبسطة للفلاح والمهندسين.'
                : 'Spectrophotometric thermal drone assessment. Utilizing specialized agricultural dye wavelengths mapped strictly inside custom GPS polygons.'}
            </p>
          </div>

          {/* User profile details from picture screen */}
          <div className="bg-slate-950/80 p-3 px-4 rounded-2xl border border-slate-850 flex items-center gap-3.5">
            <div className="text-right">
              <div className="flex items-center gap-2 justify-end text-xs font-black text-white">
                <User className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isAr ? 'المستخدم: رشيد أ.' : 'User: Rashid A.'}</span>
              </div>
              <div className="text-[10px] text-slate-400 flex items-center gap-1.5 justify-end mt-0.5">
                <Clock className="w-3 h-3 text-red-400" />
                <span>14:38:22 | OCT 12, 2034</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= DRONE SCANNING OVERLAY ================= */}
      {isDroneScanning && (
        <div className="bg-slate-950 text-white p-5 rounded-3xl border border-emerald-500 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-emerald-950 pb-2">
            <span className="text-xs font-extrabold text-emerald-400 tracking-widest flex items-center gap-2">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping" />
              {isAr ? 'البث المباشر للدرون (SKY-D)' : 'LIVE UAV MULTI-SPECTRUM ORTHOPHOTO DRONE SCANNING'}
            </span>
            <span className="font-mono text-sm font-black text-emerald-300">{scanProgress}%</span>
          </div>
          
          <div className="space-y-2">
            <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border border-slate-800">
              <div 
                className="bg-gradient-to-r from-emerald-600 to-emerald-400 h-full transition-all duration-150 rounded-full" 
                style={{ width: `${scanProgress}%` }}
              />
            </div>
            <p className="text-xs font-medium text-slate-300 italic">
              {scanPhase}
            </p>
          </div>
        </div>
      )}

      {/* SCAN REPORT NOTIFICATION */}
      {scanReport && (
        <div className="bg-emerald-950/90 border-2 border-emerald-500/80 p-4 rounded-3xl text-white flex flex-col md:flex-row items-center justify-between gap-4 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-900 border border-emerald-600 rounded-2xl text-emerald-400 shrink-0">
              <CheckCircle className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-black text-white">
                {isAr ? '✅ اكتمل الكشف الطيفي للدرون وتحديث الإحداثيات!' : '✅ UAV Diagnostic Survey Completed!'}
              </h4>
              <p className="text-xs text-emerald-300 mt-0.5">
                {isAr 
                  ? 'تم تعداد النخيل بدقة ومطابقتها بالتفصيل للصبغات وتلوين الحقل بالدليل اللوني المبسط.'
                  : 'Diagnostic values mapped. Health, temperature, and canopy sizes adjusted contextually.'}
              </p>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-2">
            <span className="p-2 px-3 bg-emerald-900/80 rounded-xl text-xs font-black text-emerald-300 flex items-center gap-1 border border-emerald-700">
              🟢 {isAr ? 'سليم: ' : 'Healthy: '} {scanReport.healthyCount}
            </span>
            <span className="p-2 px-3 bg-yellow-900/80 rounded-xl text-xs font-black text-yellow-300 flex items-center gap-1 border border-yellow-700">
              🟡 {isAr ? 'رعاية: ' : 'Needs Care: '} {scanReport.interventionCount}
            </span>
            <span className="p-2 px-3 bg-red-950/90 rounded-xl text-xs font-black text-red-350 flex items-center gap-1 border border-red-800">
              🔴 {isAr ? 'مصاب: ' : 'Infested: '} {scanReport.damagedCount}
            </span>
            <button 
              onClick={() => setScanReport(null)}
              className="p-2 px-3 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              {isAr ? 'حذف الإشعار' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {/* ================= SECONDARY SYSTEM BAR (Dropdowns & Quick Buttons) ================= */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm">
        
        {/* Left Dropdown (matches exact picture) */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wide">
              {isAr ? 'الحقل المعروض نشطاً:' : 'ACTIVE FARM DISPLAY:'}
            </span>
            <select
              value={activeFarm}
              onChange={(e) => setActiveFarm(e.target.value as 'mansour' | 'furat')}
              className="text-xs font-black text-slate-800 bg-slate-100 hover:bg-slate-200 p-2 rounded-xl border border-slate-200 focus:outline-none cursor-pointer transition-colors"
            >
              <option value="mansour">🌴 {isAr ? 'مزرعة المنصور النموذجية' : 'Al-Mansour Farm'}</option>
              <option value="furat">🌾 {isAr ? 'قضاء هيدروليكا غرب الفرات' : 'West Euphrates Basin'}</option>
            </select>
          </div>

          <div className="flex flex-col">
            <span className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wide">
              {isAr ? 'ألوان الكشف المبرمجة:' : 'AGRICULTURAL SPECTRAL BAND:'}
            </span>
            <div className="bg-slate-100 p-2 rounded-xl border border-slate-200 text-xs font-black text-slate-850 flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-500 via-yellow-400 to-red-650" />
              <span>{isAr ? 'طيف الألوان الطبية المستوردة' : 'FLIR AGRICULTURAL SPECTRAL INDEX'}</span>
            </div>
          </div>
        </div>

        {/* Dynamic button switches to exchange maps contextually - Extreme Novice Farmer simplicity */}
        <div className="bg-slate-100 p-1 rounded-2xl flex items-center gap-1 border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`px-3 py-2 text-xs font-black rounded-xl transition-all duration-200 cursor-pointer ${
              viewMode === 'split' 
                ? 'bg-emerald-600 text-white shadow-md' 
                : 'text-slate-600 hover:text-black hover:bg-slate-200/50'
            }`}
          >
            {isAr ? '◀ المقارنة بالتقسيم المائي ▶' : 'Split-Screen Swipe'}
          </button>
          
          <button
            type="button"
            onClick={() => setViewMode('satellite')}
            className={`px-3 py-2 text-xs font-black rounded-xl transition-all duration-200 cursor-pointer ${
              viewMode === 'satellite' 
                ? 'bg-slate-800 text-white shadow-md' 
                : 'text-slate-600 hover:text-black hover:bg-slate-200/50'
            }`}
          >
            {isAr ? 'الخريطة العادية' : 'Normal Map'}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('thermal')}
            className={`px-3 py-2 text-xs font-black rounded-xl transition-all duration-200 cursor-pointer flex items-center gap-1 ${
              viewMode === 'thermal' 
                ? 'bg-red-600 text-white shadow-md' 
                : 'text-slate-600 hover:text-red-600 hover:bg-slate-200/50'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            {isAr ? 'الخريطة الحرارية المبردة' : 'Thermal Heat Map'}
          </button>
        </div>

        {/* Scan and Annotate actions from screenshot */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={executeDroneScan}
            disabled={isDroneScanning}
            className={`px-4 py-2 text-xs font-extrabold rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer border ${
              isDroneScanning 
                ? 'bg-slate-200 border-slate-300 text-slate-500' 
                : 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isDroneScanning ? 'animate-spin' : ''}`} />
            {isAr ? 'إعادة مسح بالدرون' : 'RE-SCAN'}
          </button>

          <button
            type="button"
            onClick={() => alert(isAr ? 'تحديد إحداثية نقطة حرة على الخرائط!' : 'Geocentric annotation registered!')}
            className="px-3 py-2 text-xs font-black bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl transition-all cursor-pointer shadow-sm"
          >
            {isAr ? 'تدوين يدوي' : 'ANNOTATE'}
          </button>
        </div>
      </div>

      {/* ================= MAIN INTERACTIVE FIELD MAP WORKSPACE ================= */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        
        {/* Map Workspace Area (takes 3 columns) */}
        <div className="xl:col-span-3 bg-slate-900 p-4 rounded-3xl border border-slate-800 relative shadow-2xl flex flex-col min-h-[520px]">
          
          {/* Top Indicators inside the canvas frame */}
          <div className="absolute top-6 left-6 z-10 flex flex-wrap gap-2 pointer-events-none">
            <span className="bg-slate-950/95 border border-slate-800 text-slate-300 px-3 py-1 text-[9px] font-mono rounded-lg uppercase tracking-wider shadow-md">
              GPS REF: ANBAR-A4
            </span>
            <span className="bg-slate-950/95 border border-slate-800 text-emerald-400 px-3 py-1 text-[9px] font-bold rounded-lg uppercase shadow-md flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              {isAr ? 'نقاط الحدود الجغرافية مطابقة تماماً' : 'BOUNDARIES BOUNDED BY GPS'}
            </span>
          </div>

          <div className="absolute top-6 right-6 z-10 flex gap-2">
            {/* Custom Zoom controllers */}
            <div className="flex bg-slate-950/95 border border-slate-800 p-1 rounded-xl shadow-md">
              <button 
                onClick={() => setZoom(prev => Math.min(3.0, prev + 0.15))}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-extrabold text-sm cursor-pointer"
                title={isAr ? 'تقريب المظهر' : 'Zoom In'}
              >
                +
              </button>
              <button 
                onClick={() => setZoom(prev => Math.max(0.4, prev - 0.15))}
                className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 font-extrabold text-sm cursor-pointer"
                title={isAr ? 'تكبير المظهر' : 'Zoom Out'}
              >
                -
              </button>
            </div>
          </div>

          {/* Actual Canvas wrapper */}
          <div className="relative flex-1 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800/80 min-h-[460px]">
            <canvas
              ref={canvasRef}
              width={820}
              height={500}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              onClick={handleCanvasClick}
              className="w-full h-full block cursor-grab active:cursor-grabbing"
              style={{ background: '#1c120c' }}
            />

            {/* Draggable vertical notice alert */}
            <div className="absolute bottom-6 left-6 z-10 bg-slate-950/95 border border-slate-800/80 p-3 rounded-2xl pointer-events-none max-w-xs transition-all duration-300 shadow-lg">
              <p className="text-[10px] text-slate-300 leading-relaxed font-bold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {isAr
                  ? '👈 الخريطة مطابقة للحدود الطيفية. اسحب المقبس المنزلق يميناً ويساراً للمقارنة بين الطبيعي والحراري.'
                  : '👈 Maps restricted strictly inside GPS boundaries. Drag the slider to compare normal satellite vs thermal dyes.'}
              </p>
            </div>

            {/* Compass Indicator */}
            <div className="absolute bottom-6 right-6 bg-slate-950/90 border border-slate-800 p-2.5 rounded-2xl flex items-center gap-2">
              <Compass className="w-5 h-5 text-red-500 animate-pulse" />
              <div className="text-[8px] font-mono text-slate-400">
                <span className="block font-bold text-white">GRID NORTH</span>
                <span>YAW: 45.2°</span>
              </div>
            </div>
          </div>
        </div>

        {/* Legend Indicators & Right Column detail panels */}
        <div className="space-y-6">
          
          {/* ================= NOVICE FARMER LEGEND (CRITICAL USER REQUIREMENT) ================= */}
          <div className="bg-gradient-to-br from-white to-slate-50 p-5 rounded-3xl border border-slate-200 shadow-md space-y-4">
            <div>
              <span className="p-1 px-2.5 bg-emerald-100 text-emerald-850 font-extrabold text-[9px] rounded-lg inline-block uppercase">
                {isAr ? 'دليل الفحص والصبغات المبسط' : 'SIMUPLIFIED FARMING LEGEND'}
              </span>
              <h3 className="text-sm font-black text-slate-850 mt-1.5 leading-tight">
                {isAr ? 'دليل الألوان الطيفية المستوردة' : 'Agricultural Spectra Color Guide'}
              </h3>
              <p className="text-[10px] text-slate-500 mt-1">
                {isAr 
                  ? 'ألوان طيفية مستوردة خصيصاً كشواخص متباينة لتلوين الحقل وتسهيل القراءة للفلاح دون عوائق برمجية.'
                  : 'Farming dyes representing real agricultural chemical and moisture indices:'}
              </p>
            </div>

            <div className="space-y-2.5">
              {/* Green status indicator */}
              <div className="p-2.5 bg-emerald-50 rounded-2xl border border-emerald-100 flex items-start gap-2.5">
                <div className="w-4.5 h-4.5 rounded-full bg-emerald-500 border-2 border-white shadow shadow-emerald-400/50 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-black text-emerald-950">
                    {isAr ? 'اللون الأخضر: غطاء نباتي طبيعي' : 'Green Color: Natural Vegetation'}
                  </h4>
                  <p className="text-[10px] text-emerald-800 mt-0.5 leading-relaxed">
                    {isAr 
                      ? 'مؤشر ممتاز! نباتات سليمة مفعمة بالكلوروفيل وامتصاص المياه متوازن تماماً.'
                      : 'The crop is highly active. Photosynthesis is optimal, with no moisture stress or rot detected.'}
                  </p>
                </div>
              </div>

              {/* Yellow status indicator */}
              <div className="p-2.5 bg-amber-50 rounded-2xl border border-amber-100 flex items-start gap-2.5">
                <div className="w-4.5 h-4.5 rounded-full bg-amber-500 border-2 border-white shadow shadow-amber-400/50 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-black text-amber-955">
                    {isAr ? 'اللون الأصفر: مناطق تحتاج رعاية' : 'Yellow Color: Needs Immediate Care'}
                  </h4>
                  <p className="text-[10px] text-amber-805 mt-0.5 leading-relaxed">
                    {isAr 
                      ? 'انتباه! التربة تعاني من نقص جزئي برطوبة المياه أو عنصر النيتروجين والفسفور اللازمين.'
                      : 'Nitrogen levels or water saturation beginning to fall below normal. Spray and water suggested.'}
                  </p>
                </div>
              </div>

              {/* Red status indicator */}
              <div className="p-2.5 bg-red-50 rounded-2xl border border-red-100 flex items-start gap-2.5">
                <div className="w-4.5 h-4.5 rounded-full bg-red-500 border-2 border-white shadow shadow-red-400/50 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-black text-red-950 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-650 shrink-0 animate-pulse" />
                    {isAr ? 'اللون الأحمر: أجزاء مصابة أو تالفة' : 'Red Color: Infested or Stressed Area'}
                  </h4>
                  <p className="text-[10px] text-red-800 mt-0.5 leading-relaxed">
                    {isAr 
                      ? 'تحذير حرج! الدرون كشف آفة نشطة (مثل سوسة النخيل الحمراء الفتاكة) أو عفن فطري سفلي!'
                      : 'Severe hazard! Active Red Palm Weevil insect outbreak or deep root rot diagnosed.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ================= DYNAMIC SELECTED DETAIL CARD ================= */}
          {selectedItem ? (
            <div className="bg-slate-950 text-white p-5 rounded-3xl border-2 border-emerald-500 shadow-xl space-y-4 animate-fade-in relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500 rounded-full blur-[40px] opacity-15 pointer-events-none" />
              
              <div className="flex items-center justify-between border-b border-slate-900 pb-2.5">
                <span className="text-[10px] text-emerald-400 font-extrabold tracking-wider uppercase">
                  {isAr ? '🔬 الكشف الحيوي للدرون' : '🔬 DRONE GPS TELEMETRY'}
                </span>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="px-2 py-0.5 bg-slate-900 hover:bg-slate-850 text-[10px] text-slate-300 rounded-lg cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Close'}
                </button>
              </div>

              <div>
                <span className="text-[10px] text-slate-450 block font-mono">
                  GPS: {selectedItem.lat.toFixed(5)}°N, {selectedItem.lng.toFixed(5)}°E
                </span>
                <h3 className="text-base font-black text-white mt-0.5">
                  {isAr ? selectedItem.nameAr : selectedItem.nameEn}
                </h3>
                <span className="text-xs text-emerald-450 font-semibold block">
                  {isAr ? selectedItem.speciesAr : selectedItem.speciesEn}
                </span>
              </div>

              {/* Status indicator badge */}
              <div className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                selectedItem.condition === 'green' 
                  ? 'bg-emerald-950/80 border-emerald-900/60 text-emerald-300' 
                  : selectedItem.condition === 'yellow'
                  ? 'bg-amber-950/90 border-amber-900/80 text-amber-300'
                  : 'bg-red-950/90 border-red-950 text-red-300'
              }`}>
                <div className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                  selectedItem.condition === 'green' ? 'bg-emerald-500' : selectedItem.condition === 'yellow' ? 'bg-amber-500' : 'bg-red-500'
                }`} />
                <div className="text-[10px] leading-tight font-medium">
                  <strong>{isAr ? 'التصنيف الطيفي: ' : 'Spectra Status: '}</strong>
                  <span>
                    {selectedItem.condition === 'green' && (isAr ? 'غطاء نباتي طبيعي مروي ومثالي' : 'Optimal natural growth state')}
                    {selectedItem.condition === 'yellow' && (isAr ? 'يحتاج عناية - تراجع مستوى النيتروجين' : 'Deficient and drying canopy')}
                    {selectedItem.condition === 'red' && (isAr ? 'خلل مصاب بآفة نشطة - تدخل عاجل' : 'Emergency critical warning!')}
                  </span>
                </div>
              </div>

              {/* Drone Diagnosis Reports */}
              {selectedItem.issueAr && (
                <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
                  <span className="text-[9px] text-slate-400 font-extrabold tracking-widest uppercase block mb-1">
                    {isAr ? '🔬 تقرير كاميرا التشخيص المورفولوجي:' : '🔬 UAV MORPHOLOGICAL DIAGNOSIS:'}
                  </span>
                  <p className="text-xs font-black text-red-400">
                    {isAr ? selectedItem.issueAr : selectedItem.issueEn}
                  </p>
                </div>
              )}

              {/* Specs Grid */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-900 p-2 border border-slate-850 rounded-xl">
                  <span className="text-[9px] text-slate-400 block">{isAr ? 'مساحة حجم الأوراق:' : 'Canopy Block size:'}</span>
                  <span className="font-mono font-black text-white">{selectedItem.area} {isAr ? 'م²' : 'm²'}</span>
                </div>
                <div className="bg-slate-900 p-2 border border-slate-850 rounded-xl">
                  <span className="text-[9px] text-slate-400 block">{isAr ? 'بصمة الحرارة FLIR:' : 'Heat signature:'}</span>
                  <span className="font-mono font-black text-orange-450">{selectedItem.temp}°C</span>
                </div>
                <div className="bg-slate-900 p-2 border border-slate-850 rounded-xl">
                  <span className="text-[9px] text-slate-400 block">{isAr ? 'مؤشر صحة التمثيل الشجري:' : 'Photosynthesis index:'}</span>
                  <span className="font-mono font-black text-emerald-450">{selectedItem.health}%</span>
                </div>
                <div className="bg-slate-900 p-2 border border-slate-850 rounded-xl">
                  <span className="text-[9px] text-slate-400 block">{isAr ? 'رقم المعاينة:' : 'Index Slot:'}</span>
                  <span className="font-mono text-[9px] text-slate-300 block truncate">ANB-{selectedItem.id}</span>
                </div>
              </div>

              {/* Farmer quick actions */}
              <div className="pt-2 border-t border-slate-850 grid grid-cols-2 gap-2">
                <button
                  onClick={() => alert(isAr ? '🚰 صمام مياه الري الذكي #5 بدأ بالضخ الفوري إلى التربة الجغرافية.' : '🚰 Smart valve opened for automatic canopy hydration.')}
                  className="py-1.5 px-2 bg-emerald-600 hover:bg-emerald-555 text-white font-extrabold text-[10px] rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Droplets className="w-3.5 h-3.5" />
                  {isAr ? 'سقي فوري' : 'Irrigate Zone'}
                </button>
                <button
                  onClick={() => alert(isAr ? '🌿 تم جدولة مروحية رش المبيد الكيميائي لمكافحة الآفة في القطعة.' : '🌿 Safe compound pesticide spray scheduled for this grid.')}
                  className="py-1.5 px-2 bg-slate-900 hover:bg-slate-850 text-slate-200 font-extrabold text-[10px] rounded-xl flex items-center justify-center gap-1 cursor-pointer border border-slate-800 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                  {isAr ? 'مضاد سريع للآفة' : 'Bio Spray'}
                </button>
              </div>

            </div>
          ) : (
            <div className="bg-white border border-slate-200 p-6 rounded-3xl text-center space-y-3 shadow-sm">
              <div className="w-11 h-11 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
                <MapPin className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-widest">
                {isAr ? 'مستكشف المحاصيل الذكي' : 'GEOSPATIAL INSPECTOR'}
              </h4>
              <p className="text-[11px] text-slate-505 leading-normal">
                {isAr
                  ? 'انقر على أي جزء من أطراف الخريطة أو الأشجار داخل الإطار الأخضر لمعاينة إحصائيات التربة، ونوع المرض والحرارة للغصون المذكورة.'
                  : 'Click any citrus tree foliage, soil segment, or canal coordinate enclosed by the GPS border to read diagnosis.'}
              </p>
              <div className="text-[9px] text-slate-400 border-t border-slate-100 pt-2 font-medium">
                {isAr ? '💡 التقريب متاح بالتحريك بالسحب واللمس' : '💡 Supports responsive zooming and panning drag gestures.'}
              </div>
            </div>
          )}

          {/* ================= MAP LAYERS CONTROLLER ================= */}
          <div className="bg-white p-5 rounded-3xl border border-slate-200 space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600" />
                {isAr ? 'طبقات المعاينة الرادارية' : 'Geospatial Map Layers'}
              </h3>
            </div>

            <div className="space-y-3">
              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-600 transition-colors">
                    {isAr ? 'تظليل التضاريس الجبلية' : '3D Sand Dunes Contours'}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {isAr ? 'تجسيد جروف نهر الفرات والرتوش الرملية' : 'Drape physical relief structures over background soil'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={showTerrain3D}
                  onChange={() => setShowTerrain3D(!showTerrain3D)}
                  className="w-4 h-4 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-600 transition-colors">
                    {isAr ? 'الخرائط الكثيفة الطيفية' : 'Spectral Dye Density'}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {isAr ? 'عزل أشعة الصبغة الملونة للفحص' : 'Toggle micro-level FLIR radiation halos'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={showThermalMap}
                  onChange={() => setShowThermalMap(!showThermalMap)}
                  className="w-4 h-4 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-600 transition-colors">
                    {isAr ? 'مجاري المياه والري للفرات' : 'Euphrates Water Canal Lines'}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {isAr ? 'توطين مفرخات المياه ومنافذ الصمامات' : 'Trace physical canal currents & flow paths'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={showWaterFlow}
                  onChange={() => setShowWaterFlow(!showWaterFlow)}
                  className="w-4 h-4 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-700 group-hover:text-emerald-600 transition-colors">
                    {isAr ? 'أدلة المستشعرات فوق تيجان النجر' : 'Canopy Sensor Dot Anchors'}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {isAr ? 'النقاط الدائرية اللامعة للفحص الذاتي' : 'Enable clickable status circles above palms'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={showLeafSensors}
                  onChange={() => setShowLeafSensors(!showLeafSensors)}
                  className="w-4 h-4 text-emerald-600 bg-slate-100 border-slate-300 rounded focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                />
              </label>
            </div>
          </div>

          {/* ================= SPECTROMETRY FLIR COLOR SCALE LEGENDS ================= */}
          <div className="bg-slate-900 text-white p-4 rounded-3xl border border-slate-800 shadow-sm space-y-2.5">
            <div className="flex justify-between items-center text-[10px] font-black uppercase text-slate-400">
              <span>{isAr ? 'تدرج صبغات الأشعة FLIR' : 'FLIR SPECTRUM (°C)'}</span>
              <span className="text-red-400">MAX 44.5°C</span>
            </div>

            <div className="space-y-1">
              <div className="h-4.5 w-full rounded bg-gradient-to-r from-indigo-950 via-purple-700 via-red-650 via-orange-500 to-yellow-250 border border-slate-800" />
              <div className="flex justify-between text-[9px] font-mono text-slate-400 font-bold">
                <span>20°C ({isAr ? 'مستقر بارد' : 'Cool Saturated'})</span>
                <span>30°C ({isAr ? 'مستقر طبيعي' : 'Normal Active'})</span>
                <span>40°C ({isAr ? 'تلف / إجهاد حار' : 'Outbreak Hot'})</span>
              </div>
            </div>

            <p className="text-[10px] text-slate-450 leading-normal italic">
              {isAr 
                ? 'ℹ️ الصبغات مستوردة برمجياً: اللون الأخضر طبيعي ونباتي، الأصفر جفاف خفيف في التربة، والأحمر آفة حادة كـسوسة النخيل.'
                : 'ℹ️ Colors derived from dye bands: Green indicates natural vegetation, Yellow states areas needing careful oversight, and Red highlights active disease.'}
            </p>
          </div>

        </div>

      </div>

    </div>
  );
}
