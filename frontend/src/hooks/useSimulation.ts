/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback } from 'react';
import { SimData, Zone } from '../types';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { 
  doc, 
  setDoc, 
  deleteDoc, 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  serverTimestamp
} from 'firebase/firestore';

const DEFAULT_REAL_ZONES: Zone[] = [
  { id: 0, nameAr: 'المنطقة الشمالية', nameEn: 'North Field', total: 50, healthy: 48, infected: 2, dead: 0, moisture: 0, temp: 0, irrigation: false, cropType: 'rice' },
  { id: 1, nameAr: 'المنطقة الغربية', nameEn: 'West Field', total: 45, healthy: 41, infected: 4, dead: 0, moisture: 0, temp: 0, irrigation: false, cropType: 'citrus' },
  { id: 2, nameAr: 'المنطقة الشرقية', nameEn: 'East Field', total: 60, healthy: 59, infected: 1, dead: 0, moisture: 0, temp: 0, irrigation: false, cropType: 'wheat' },
  { id: 3, nameAr: 'المنطقة الجنوبية', nameEn: 'South Field', total: 40, healthy: 38, infected: 2, dead: 0, moisture: 0, temp: 0, irrigation: false, cropType: 'vegetable' },
];

const DEFAULT_TELEMETRY: SimData = {
  tick: 1,
  day: 1,
  hour: 8,
  temp: 0,
  humidity: 0,
  wind: 0,
  solar: 0,
  rain: 0,
  soilMoisture: 0,
  soilPH: 0,
  nitrogen: 0,
  phosphorus: 0,
  potassium: 0,
  ec: 0,
  zones: DEFAULT_REAL_ZONES,
  logs: [
    { msg: 'الهوية الرقمية نشطة - بانتظار ربط الحساسات الأرضية الفعلية', color: '#10b981', timestamp: '08:00' },
    { msg: 'Skyd Platform activated - Awaiting physical ground telemetry sensor connection', color: '#10b981', timestamp: '08:01' }
  ],
};

export function useSimulation(isAr: boolean = true) {
  const [userId, setUserId] = useState<string | null>(() => auth.currentUser?.uid || null);
  const [data, setData] = useState<SimData>(DEFAULT_TELEMETRY);
  const [history, setHistory] = useState<any[]>([]);

  // Safely write full simulation condition snapshots into the Firestore history sub-collection
  const writeHistorySnapshot = useCallback(async (currentData: SimData, currentUserId: string) => {
    if (!currentUserId || currentUserId.startsWith('local_')) {
      // Manage local history inside localStorage too
      try {
        const localHistKey = `skyd_local_history_${currentUserId}`;
        const savedHistJson = localStorage.getItem(localHistKey);
        let currHist: any[] = [];
        if (savedHistJson) {
          currHist = JSON.parse(savedHistJson);
        }
        const newHistItem = {
          id: `hist_local_${Date.now()}`,
          temp: Number(currentData.temp),
          humidity: Number(currentData.humidity),
          wind: Number(currentData.wind),
          solar: Number(currentData.solar),
          soilMoisture: Number(currentData.soilMoisture),
          soilPH: Number(currentData.soilPH),
          nitrogen: Number(currentData.nitrogen),
          phosphorus: Number(currentData.phosphorus),
          potassium: Number(currentData.potassium),
          ec: Number(currentData.ec),
          tick: Number(currentData.tick),
          hour: Number(currentData.hour),
          day: Number(currentData.day),
          createdAt: new Date().toISOString(),
        };
        const nextHist = [...currHist, newHistItem].slice(-14);
        localStorage.setItem(localHistKey, JSON.stringify(nextHist));
        setHistory(nextHist.map(h => ({ ...h, createdAt: new Date(h.createdAt) })));
      } catch (e) {
        console.error("Error managing local history fallback:", e);
      }
      return;
    }
    try {
      const historyColRef = collection(db, 'users', currentUserId, 'history');
      const historyDocId = `hist_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const docRef = doc(historyColRef, historyDocId);
      await setDoc(docRef, {
        temp: Number(currentData.temp),
        humidity: Number(currentData.humidity),
        wind: Number(currentData.wind),
        solar: Number(currentData.solar),
        soilMoisture: Number(currentData.soilMoisture),
        soilPH: Number(currentData.soilPH),
        nitrogen: Number(currentData.nitrogen ?? 45),
        phosphorus: Number(currentData.phosphorus ?? 30),
        potassium: Number(currentData.potassium ?? 50),
        ec: Number(currentData.ec ?? 1.2),
        tick: Number(currentData.tick),
        hour: Number(currentData.hour),
        day: Number(currentData.day),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error("Error writing full history snapshot to Firestore:", error);
    }
  }, []);

  // Monitor Auth Changes to update target synchronization path
  useEffect(() => {
    return auth.onAuthStateChanged((firebaseUser) => {
      if (firebaseUser) {
        setUserId(firebaseUser.uid);
      } else {
        // If there's a local user session in localStorage, use that as fallback
        const savedSession = localStorage.getItem('skyd_active_user') || localStorage.getItem('skyed_active_user');
        if (savedSession) {
          try {
            const parsed = JSON.parse(savedSession);
            setUserId(parsed.uid || 'local_admin');
          } catch (e) {
            setUserId(null);
            setData(DEFAULT_TELEMETRY);
          }
        } else {
          setUserId(null);
          setData(DEFAULT_TELEMETRY);
        }
      }
    });
  }, []);

  // Sync state and history for local-only users
  useEffect(() => {
    if (!userId || !userId.startsWith('local_')) return;

    const saved = localStorage.getItem(`skyd_local_sim_${userId}`) || localStorage.getItem(`skyed_local_sim_${userId}`);
    if (saved) {
      try {
        setData(JSON.parse(saved));
      } catch (e) {
        setData(DEFAULT_TELEMETRY);
      }
    } else {
      setData(DEFAULT_TELEMETRY);
    }

    const localHistKey = `skyd_local_history_${userId}`;
    const savedHist = localStorage.getItem(localHistKey);
    if (savedHist) {
      try {
        const parsedHist = JSON.parse(savedHist).map((h: any) => ({
          ...h,
          createdAt: new Date(h.createdAt),
        }));
        setHistory(parsedHist);
      } catch (e) {
        // Generate realistic local historical baseline if memory is clear
        const dummyHist = Array.from({ length: 10 }).map((_, i) => {
          const hour = (8 + i) % 24;
          const day = 1 + Math.floor((8 + i) / 24);
          return {
            id: `dummy_hist_${i}`,
            temp: 22 + Math.sin(i) * 5,
            humidity: 50 + Math.cos(i) * 15,
            wind: 10 + i,
            solar: hour >= 6 && hour <= 18 ? 400 + Math.sin(i) * 200 : 0,
            soilMoisture: 45 + Math.sin(i) * 10,
            soilPH: 6.5,
            nitrogen: 42 + (i % 3) * 2,
            phosphorus: 28 + (i % 2) * 2,
            potassium: 48 + (i % 4) * 2,
            ec: 1.1 + (i % 3) * 0.1,
            tick: i + 1,
            hour,
            day,
            createdAt: new Date(Date.now() - (10 - i) * 3600 * 1000),
          };
        });
        setHistory(dummyHist);
        localStorage.setItem(localHistKey, JSON.stringify(dummyHist));
      }
    } else {
      // Pre-populate dummy array to give visual charts immediately
      const dummyHist = Array.from({ length: 10 }).map((_, i) => {
        const hour = (8 + i) % 24;
        const day = 1 + Math.floor((8 + i) / 24);
        return {
          id: `dummy_hist_${i}`,
          temp: 22 + Math.sin(i) * 5,
          humidity: 50 + Math.cos(i) * 15,
          wind: 10 + i,
          solar: hour >= 6 && hour <= 18 ? 400 + Math.sin(i) * 200 : 0,
          soilMoisture: 45 + Math.sin(i) * 10,
          soilPH: 6.5,
          nitrogen: 42 + (i % 3) * 2,
          phosphorus: 28 + (i % 2) * 2,
          potassium: 48 + (i % 4) * 2,
          ec: 1.1 + (i % 3) * 0.1,
          tick: i + 1,
          hour,
          day,
          createdAt: new Date(Date.now() - (10 - i) * 3600 * 1000),
        };
      });
      setHistory(dummyHist);
      localStorage.setItem(localHistKey, JSON.stringify(dummyHist));
    }
  }, [userId]);

  // Synchronize Firestore collections with React State
  useEffect(() => {
    if (!userId || userId.startsWith('local_')) return;

    // 1. Telemetry main doc synchronization
    const telemetryDocRef = doc(db, 'users', userId, 'telemetry', 'main');
    const unsubscribeTelemetry = onSnapshot(telemetryDocRef, (snapshot) => {
      if (snapshot.exists()) {
        const d = snapshot.data();
        setData((prev) => ({
          ...prev,
          temp: typeof d.temp === 'number' ? d.temp : prev.temp,
          humidity: typeof d.humidity === 'number' ? d.humidity : prev.humidity,
          wind: typeof d.wind === 'number' ? d.wind : prev.wind,
          solar: typeof d.solar === 'number' ? d.solar : prev.solar,
          soilPH: typeof d.soilPH === 'number' ? d.soilPH : prev.soilPH,
          nitrogen: typeof d.nitrogen === 'number' ? d.nitrogen : prev.nitrogen,
          phosphorus: typeof d.phosphorus === 'number' ? d.phosphorus : prev.phosphorus,
          potassium: typeof d.potassium === 'number' ? d.potassium : prev.potassium,
          ec: typeof d.ec === 'number' ? d.ec : prev.ec,
        }));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${userId}/telemetry/main`);
    });

    // 2. Zones sub-collection synchronization
    const zonesCollectionRef = collection(db, 'users', userId, 'zones');
    const unsubscribeZones = onSnapshot(zonesCollectionRef, (snapshot) => {
      const loadedZones: Zone[] = [];
      snapshot.forEach((doc) => {
        const d = doc.data();
        loadedZones.push({
          id: Number(doc.id),
          nameAr: d.nameAr || '',
          nameEn: d.nameEn || '',
          total: Number(d.total ?? 0),
          healthy: Number(d.healthy ?? 0),
          infected: Number(d.infected ?? 0),
          dead: Number(d.dead ?? 0),
          moisture: Number(d.moisture ?? 0),
          temp: Number(d.temp ?? 0),
          irrigation: Boolean(d.irrigation ?? false),
          cropType: d.cropType || 'vegetable',
        });
      });

      // Maintain ascending numerical alignment
      loadedZones.sort((a, b) => a.id - b.id);

      setData((prev) => {
        const avg = loadedZones.length > 0 
          ? loadedZones.reduce((acc, z) => acc + z.moisture, 0) / loadedZones.length 
          : 0;
        return {
          ...prev,
          zones: loadedZones,
          soilMoisture: avg,
        };
      });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${userId}/zones`);
    });

    // 3. Logs sub-collection synchronization (limited to 50 for performance)
    const logsCollectionRef = collection(db, 'users', userId, 'logs');
    const logsQuery = query(logsCollectionRef, orderBy('createdAt', 'desc'), limit(50));
    const unsubscribeLogs = onSnapshot(logsQuery, (snapshot) => {
      const loadedLogs: { msg: string; color: string; timestamp: string }[] = [];
      snapshot.forEach((doc) => {
        const d = doc.data();
        loadedLogs.push({
          msg: d.msg || '',
          color: d.color || '#10b981',
          timestamp: d.timestamp || '00:00',
        });
      });

      setData((prev) => ({
        ...prev,
        logs: loadedLogs,
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${userId}/logs`);
    });

    // 4. Historical telemetry snapshots synchronization
    const historyColRef = collection(db, 'users', userId, 'history');
    const historyQuery = query(historyColRef, orderBy('createdAt', 'desc'), limit(14));
    const unsubscribeHistory = onSnapshot(historyQuery, (snapshot) => {
      const loadedHist: any[] = [];
      snapshot.forEach((doc) => {
        const d = doc.data();
        loadedHist.push({
          id: doc.id,
          ...d,
          createdAt: d.createdAt?.toDate?.() || new Date(),
        });
      });
      // Chronological ascending alignment for timeline plotting
      loadedHist.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      setHistory(loadedHist);
    }, (error) => {
      console.warn("Could not synchronize historical data collection, probably deploying rules:", error);
    });

    return () => {
      unsubscribeTelemetry();
      unsubscribeZones();
      unsubscribeLogs();
      unsubscribeHistory();
    };
  }, [userId]);

  // Command to advance simulation clock by 1 full step statically
  const advanceHour = useCallback(async () => {
    if (!userId) return;
    setData((prev) => {
      let nextHour = prev.hour + 1;
      let nextDay = prev.day;
      if (nextHour >= 24) {
        nextHour = 0;
        nextDay += 1;
      }
      const nextTick = prev.tick + 1;

      const next: SimData = {
        ...prev,
        tick: nextTick,
        hour: nextHour,
        day: nextDay,
      };

      // Trigger commits
      if (userId.startsWith('local_')) {
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
      } else {
        const telemetryDocRef = doc(db, 'users', userId, 'telemetry', 'main');
        setDoc(telemetryDocRef, {
          tick: nextTick,
          hour: nextHour,
          day: nextDay,
          updatedAt: serverTimestamp(),
        }, { merge: true }).catch(err => console.warn(err));
      }

      writeHistorySnapshot(next, userId);
      return next;
    });
  }, [userId, writeHistorySnapshot]);

  // Manually update farm telemetry inputs
  const updateTelemetry = useCallback(async (key: keyof SimData, value: any) => {
    if (!userId) return;
    let next: SimData | null = null;
    if (userId.startsWith('local_')) {
      setData((prev) => {
        next = { ...prev };
        if (key === 'temp' || key === 'humidity' || key === 'wind' || key === 'solar' || key === 'soilPH' || key === 'nitrogen' || key === 'phosphorus' || key === 'potassium' || key === 'ec') {
          (next as any)[key] = value;
        }
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
        return next;
      });
      if (next) writeHistorySnapshot(next, userId);
      return;
    }
    try {
      const telemetryDocRef = doc(db, 'users', userId, 'telemetry', 'main');
      const patch: any = {};
      if (key === 'temp' || key === 'humidity' || key === 'wind' || key === 'solar' || key === 'soilPH' || key === 'nitrogen' || key === 'phosphorus' || key === 'potassium' || key === 'ec') {
        patch[key] = value;
        patch.updatedAt = serverTimestamp();
        await setDoc(telemetryDocRef, patch, { merge: true });
        
        const updatedData = { ...data, [key]: value };
        await writeHistorySnapshot(updatedData, userId);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/telemetry/main`);
    }
  }, [userId, data, writeHistorySnapshot]);

  // Update a specific zone
  const updateZone = useCallback(async (zoneId: number, fields: Partial<Zone>) => {
    if (!userId) return;
    if (userId.startsWith('local_')) {
      setData((prev) => {
        const zones = prev.zones.map((z) => {
          if (z.id === zoneId) {
            const updated = { ...z, ...fields };
            updated.total = Number(updated.healthy || 0) + Number(updated.infected || 0) + Number(updated.dead || 0);
            return updated;
          }
          return z;
        });
        const avg = zones.length > 0 ? zones.reduce((acc, z) => acc + z.moisture, 0) / zones.length : 0;
        const next = { ...prev, zones, soilMoisture: avg };
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const zoneDocRef = doc(db, 'users', userId, 'zones', String(zoneId));
      
      // Fetch existing zone to compute totals accurately
      const existingZone = data.zones.find(z => z.id === zoneId);
      if (!existingZone) return;

      const updated = { ...existingZone, ...fields };
      const total = Number(updated.healthy || 0) + Number(updated.infected || 0) + Number(updated.dead || 0);

      await setDoc(zoneDocRef, {
        id: String(zoneId),
        nameAr: updated.nameAr,
        nameEn: updated.nameEn,
        total: total,
        healthy: Number(updated.healthy),
        infected: Number(updated.infected),
        dead: Number(updated.dead),
        moisture: Number(updated.moisture),
        temp: Number(updated.temp),
        irrigation: Boolean(updated.irrigation),
        cropType: updated.cropType || 'vegetable',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/zones/${zoneId}`);
    }
  }, [userId, data.zones]);

  // Create a new agricultural zone
  const addZone = useCallback(async (nameAr: string, nameEn: string, healthy: number, moisture: number, temp: number, cropType: string = 'vegetable') => {
    if (!userId) return;
    const newId = data.zones.length > 0 ? Math.max(...data.zones.map(z => z.id)) + 1 : 0;
    if (userId.startsWith('local_')) {
      setData((prev) => {
        const newZ: Zone = {
          id: newId,
          nameAr,
          nameEn,
          total: Number(healthy),
          healthy: Number(healthy),
          infected: 0,
          dead: 0,
          moisture: Number(moisture),
          temp: Number(temp),
          irrigation: false,
          cropType: cropType,
        };
        const zones = [...prev.zones, newZ].sort((a, b) => a.id - b.id);
        const avg = zones.length > 0 ? zones.reduce((acc, z) => acc + z.moisture, 0) / zones.length : 0;
        const next = { ...prev, zones, soilMoisture: avg };
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const zoneDocRef = doc(db, 'users', userId, 'zones', String(newId));

      await setDoc(zoneDocRef, {
        id: String(newId),
        nameAr,
        nameEn,
        total: Number(healthy),
        healthy: Number(healthy),
        infected: 0,
        dead: 0,
        moisture: Number(moisture),
        temp: Number(temp),
        irrigation: false,
        cropType: cropType,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${userId}/zones/${newId}`);
    }
  }, [userId, data.zones]);

  // Delete an agricultural zone
  const deleteZone = useCallback(async (id: number) => {
    if (!userId) return;
    if (userId.startsWith('local_')) {
      setData((prev) => {
        const zones = prev.zones.filter(z => z.id !== id);
        const avg = zones.length > 0 ? zones.reduce((acc, z) => acc + z.moisture, 0) / zones.length : 0;
        const next = { ...prev, zones, soilMoisture: avg };
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const zoneDocRef = doc(db, 'users', userId, 'zones', String(id));
      await deleteDoc(zoneDocRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/zones/${id}`);
    }
  }, [userId]);

  // Add an audit compliance log
  const addLog = useCallback(async (msg: string) => {
    if (!userId) return;
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (userId.startsWith('local_')) {
      setData((prev) => {
        const nextLog = { msg, color: '#10b981', timestamp: timeStr };
        const logs = [nextLog, ...prev.logs].slice(0, 50);
        const next = { ...prev, logs };
        localStorage.setItem(`skyd_local_sim_${userId}`, JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const logId = `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const logDocRef = doc(db, 'users', userId, 'logs', logId);

      await setDoc(logDocRef, {
        msg,
        color: '#10b981',
        timestamp: timeStr,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${userId}/logs`);
    }
  }, [userId]);

  // Treat zone infections
  const treatZone = useCallback(async (id: number) => {
    if (!userId) return;
    if (userId.startsWith('local_')) {
      const existingZone = data.zones.find(z => z.id === id);
      if (!existingZone) return;

      const cured = existingZone.infected;
      await updateZone(id, {
        healthy: existingZone.healthy + cured,
        infected: 0
      });
      await addLog(isAr 
        ? `تمت معالجة كافة الإصابات بالمنطقة: ${existingZone?.nameAr || id}`
        : `Treated all infection anomalies in Zone: ${existingZone?.nameEn || id}`
      );
      return;
    }
    try {
      const existingZone = data.zones.find(z => z.id === id);
      if (!existingZone) return;

      const cured = existingZone.infected;
      const zoneDocRef = doc(db, 'users', userId, 'zones', String(id));

      await setDoc(zoneDocRef, {
        ...existingZone,
        id: String(id),
        healthy: existingZone.healthy + cured,
        infected: 0,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      await addLog(isAr 
        ? `تمت معالجة كافة الإصابات بالمنطقة: ${existingZone?.nameAr || id}`
        : `Treated all infection anomalies in Zone: ${existingZone?.nameEn || id}`
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/zones/${id}`);
    }
  }, [userId, data.zones, addLog, updateZone, isAr]);

  // Toggle zone irrigation
  const toggleIrrigation = useCallback(async (id: number) => {
    if (!userId) return;
    if (userId.startsWith('local_')) {
      const existingZone = data.zones.find(z => z.id === id);
      if (!existingZone) return;

      const nextIrrigation = !existingZone.irrigation;
      await updateZone(id, { irrigation: nextIrrigation });
      await addLog(isAr 
        ? (nextIrrigation 
            ? `قام الفلاح بفتح صمام الري في المنطقة: ${existingZone.nameAr}`
            : `قام الفلاح بإغلاق صمام الري في المنطقة: ${existingZone.nameAr}`)
        : (nextIrrigation 
            ? `Farmer opened the flow irrigation valve in Zone: ${existingZone.nameEn}`
            : `Farmer closed the flow irrigation valve in Zone: ${existingZone.nameEn}`)
      );
      return;
    }
    try {
      const existingZone = data.zones.find(z => z.id === id);
      if (!existingZone) return;

      const nextIrrigation = !existingZone.irrigation;
      const zoneDocRef = doc(db, 'users', userId, 'zones', String(id));

      await setDoc(zoneDocRef, {
        ...existingZone,
        id: String(id),
        irrigation: nextIrrigation,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      await addLog(isAr 
        ? (nextIrrigation 
            ? `قام الفلاح بفتح صمام الري في المنطقة: ${existingZone.nameAr}`
            : `قام الفلاح بإغلاق صمام الري في المنطقة: ${existingZone.nameAr}`)
        : (nextIrrigation 
            ? `Farmer opened the flow irrigation valve in Zone: ${existingZone.nameEn}`
            : `Farmer closed the flow irrigation valve in Zone: ${existingZone.nameEn}`)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/zones/${id}`);
    }
  }, [userId, data.zones, addLog, updateZone, isAr]);

  return {
    data,
    history,
    advanceHour,
    updateTelemetry,
    updateZone,
    addZone,
    deleteZone,
    addLog,
    treatZone,
    toggleIrrigation
  };
}
