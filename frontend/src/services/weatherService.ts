/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface WeatherTelemetryData {
  temp: number;
  humidity: number;
  wind: number;
  solar: number;
}

export interface DayForecast {
  temp: number;
  dayName: string;
  icon: string;
  desc: string;
  descAr: string;
}

/**
 * Extracts the centroid GPS lat,lon from savedGeoJSON geometry.
 */
export function getCentroid(geojson: any): [number, number] {
  if (!geojson) return [32.3213, 44.3211]; // Default Iraqi farming coords (Babylon area)
  try {
    const geometry = geojson.geometry || geojson;
    if (geometry.type === 'Point') {
      return [geometry.coordinates[1], geometry.coordinates[0]];
    }
    if (geometry.type === 'Polygon') {
      const coords = geometry.coordinates[0];
      let sumLat = 0;
      let sumLon = 0;
      for (const coord of coords) {
        sumLon += coord[0];
        sumLat += coord[1];
      }
      return [sumLat / coords.length, sumLon / coords.length];
    }
    if (geometry.type === 'MultiPolygon') {
      const polygons = geometry.coordinates;
      let sumLat = 0;
      let sumLon = 0;
      let count = 0;
      for (const polygon of polygons) {
        for (const coord of polygon[0]) {
          sumLon += coord[0];
          sumLat += coord[1];
          count++;
        }
      }
      if (count > 0) {
        return [sumLat / count, sumLon / count];
      }
    }
  } catch (e) {
    console.error("Error calculating centroid from geojson in weatherService:", e);
  }
  return [32.3213, 44.3211];
}

/**
 * Calculates solar radiation approximately based on clouds and local hour.
 * @param clouds Coverage percentage [0-100]
 */
export function calculateSolar(clouds: number): number {
  const hour = new Date().getHours();
  // Safe sinusoide representing daytime cycle peaking at 12:00
  const daytimeFactor = Math.max(0, Math.sin(((hour - 6) * Math.PI) / 12));
  const maxRadiation = 850; // W/m2 clear sun peak
  const cloudFactor = 1 - (clouds / 100) * 0.7; // Clouds reduce up to 70% radiation
  return maxRadiation * daytimeFactor * cloudFactor;
}

/**
 * Fetches current weather from OpenWeatherMap and caches the results in Firebase
 * to stay strictly under rate limits (only queries if older than 30 minutes).
 */
export async function getLiveWeather(
  userId: string,
  lat: number,
  lon: number,
  apiKey: string,
  forceRefresh = false
): Promise<WeatherTelemetryData | null> {
  if (!apiKey || !userId) return null;

  const cacheDocRef = doc(db, 'users', userId, 'telemetry', 'weather_cache');

  if (!forceRefresh) {
    try {
      const cachedSnap = await getDoc(cacheDocRef);
      if (cachedSnap.exists()) {
        const cached = cachedSnap.data();
        const lastFetched = cached.fetchedAt?.toDate();
        if (lastFetched) {
          const mDiff = (Date.now() - lastFetched.getTime()) / 60000;
          if (mDiff < 30) {
            console.log(`Weather service: Loaded from Firestore cache (${mDiff.toFixed(1)} mins old)`);
            return cached.weatherData as WeatherTelemetryData;
          }
        }
      }
    } catch (e) {
      console.warn("Could not retrieve weather cache from Firestore:", e);
    }
  }

  // Fetch from OpenWeatherMap
  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`OpenWeatherMap returned status ${res.status}`);
    }
    const data = await res.json();
    
    // Map OWM fields
    const clouds = data.clouds?.all ?? 0;
    const weatherData: WeatherTelemetryData = {
      temp: data.main?.temp ?? 24.5,
      humidity: data.main?.humidity ?? 45,
      wind: (data.wind?.speed ?? 3.5) * 3.6, // m/s to km/h
      solar: calculateSolar(clouds),
    };

    // Cache the outcome back to Firestore
    await setDoc(cacheDocRef, {
      weatherData,
      fetchedAt: serverTimestamp(),
      lat,
      lon,
    });

    // Also update telemetry main doc directly with the fresh values
    const telemetryMainRef = doc(db, 'users', userId, 'telemetry', 'main');
    await setDoc(telemetryMainRef, {
      temp: weatherData.temp,
      humidity: weatherData.humidity,
      wind: weatherData.wind,
      solar: weatherData.solar,
      updatedAt: serverTimestamp(),
    }, { merge: true });

    return weatherData;
  } catch (error) {
    console.error("Error in getLiveWeather service call:", error);
    return null;
  }
}

/**
 * Fetches 5-day forecast, parses it and groups by days.
 */
export async function get5DayForecast(
  lat: number,
  lon: number,
  apiKey: string
): Promise<DayForecast[]> {
  if (!apiKey) return [];
  try {
    const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`OpenWeatherMap Forecast returned status ${res.status}`);
    }
    const data = await res.json();
    
    // OpenWeatherMap forecast returns 40 list elements in 3-hour chunks
    const list = data.list || [];
    
    // Map of unique days
    const daysMap = new Map<string, any>();
    const weekdayAr = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const weekdayEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    for (const item of list) {
      const date = new Date(item.dt * 1000);
      const dayKey = date.toLocaleDateString('en-US', { weekday: 'long' });
      
      // Select mid-day readings around 12:00 PM if possible for representative metrics
      const hour = date.getHours();
      if (!daysMap.has(dayKey) || (hour >= 11 && hour <= 13)) {
        daysMap.set(dayKey, item);
      }
    }

    const result: DayForecast[] = [];
    const daysList = Array.from(daysMap.values()).slice(0, 5);

    for (const item of daysList) {
      const date = new Date(item.dt * 1000);
      const dayIdx = date.getDay();
      const mainWeather = item.weather?.[0] || {};
      const code = mainWeather.icon || "01d";
      
      // Determine elegant icons using condition ids
      let icon = "Sun";
      if (code.includes("09") || code.includes("10")) icon = "CloudRain";
      else if (code.includes("11")) icon = "CloudLightning";
      else if (code.includes("13")) icon = "Snowflake";
      else if (code.includes("02") || code.includes("03") || code.includes("04")) icon = "Cloud";
      else if (code.includes("50")) icon = "Wind";

      result.push({
        temp: item.main?.temp ?? 20,
        dayName: weekdayEn[dayIdx],
        desc: mainWeather.main ?? "Clear",
        descAr: mainWeather.description ?? "صافي",
        icon,
      });
    }

    return result;
  } catch (error) {
    console.error("Error in get5DayForecast call:", error);
    return [];
  }
}
