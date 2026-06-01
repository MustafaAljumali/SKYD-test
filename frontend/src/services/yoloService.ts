/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface YOLODetection {
  class: string;
  class_ar: string;
  confidence: number; // 0.0 - 1.0
  severity: 'low' | 'medium' | 'high' | 'critical';
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  treatment: string;
  treatment_ar: string;
}

export interface YOLOResult {
  zoneId: string;
  imageId: string;
  timestamp: string;
  summary: {
    total_plants: number;
    healthy: number;
    infected: number;
    dead: number;
    healthScore: number;
  };
  detections: YOLODetection[];
  ndvi_estimate?: number;
  model_version: string;
}

/**
 * Triggers a real-time YOLOv8 convolutional disease classification scan.
 */
export async function analyzeImage(
  imageFile: File | Blob | string, // File object or base64 data string
  zoneId: number,
  backendUrl: string,
  authToken: string,
  farmId = 'skyd_farm_01'
): Promise<YOLOResult> {
  if (!backendUrl) {
    throw new Error("YOLOv8 Backend Service endpoint is not configured in Settings.");
  }

  const endpoint = `${backendUrl.trim()}/v1/crop-health/analyze`;
  const formData = new FormData();
  formData.append('zoneId', zoneId.toString());
  formData.append('farmId', farmId);

  if (typeof imageFile === 'string') {
    // If it is a base64 data string, convert to Blob or pass as base64 JSON
    const resBlob = await fetch(imageFile);
    const blob = await resBlob.blob();
    formData.append('image', blob, `zone_${zoneId}_drone_scan.jpg`);
  } else {
    formData.append('image', imageFile);
  }

  const headers: any = {};
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: formData
  });

  if (!response.ok) {
    throw new Error(`YOLOv8 Analysis service error with status code ${response.status}`);
  }

  return await response.json();
}
