import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || "3000");
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

// Enable large JSON body payloads for base64 image drone scans
app.use(express.json({ limit: '12mb' }));

// ── Gemini Client (lazy init) ─────────────────────────────────────────────────
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("GEMINI_API_KEY key is missing. Set it in your .env file.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: { 'User-Agent': 'asfs-frontend' },
      }
    });
  }
  return aiClient;
}

// ── Proxy: توجيه طلبات الباكند FastAPI ────────────────────────────────────────
app.use('/api/backend', async (req, res) => {
  try {
    const targetPath = req.url;
    const targetUrl = `${BACKEND_URL}/api/v1${targetPath}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization as string;
    }

    const fetchOptions: RequestInit = {
      method: req.method,
      headers,
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const backendRes = await fetch(targetUrl, fetchOptions);
    const data = await backendRes.json();
    res.status(backendRes.status).json(data);
  } catch (err: any) {
    console.error("[Backend Proxy Error]:", err.message);
    res.status(502).json({ error: "Backend service unavailable", detail: err.message });
  }
});

// ── API: Gemini AI Farm Advice ────────────────────────────────────────────────
app.post("/api/gemini/advice", async (req, res) => {
  try {
    const { telemetry, zones, language } = req.body;
    const ai = getGeminiClient();

    const result = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are a professional agricultural expert specialized in Iraqi farming conditions. 
      Analyze this farm state and provide exactly 3 tailored smart recommendations and a premium advisor summary:
      Telemetry data: Temperature=${telemetry.temp}°C, Humidity=${telemetry.humidity}%, Wind speed=${telemetry.wind}km/h, Solar radiation=${telemetry.solar}W/m², Soil pH=${telemetry.soilPH}.
      Zones: ${JSON.stringify(zones)}.
      Ensure output contains both Arabic and English translations of the items.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            directiveAr: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of exactly 3 tactical recommendations in Arabic."
            },
            directiveEn: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of exactly 3 tactical recommendations in English."
            },
            summaryAr: {
              type: Type.STRING,
              description: "One short reassuring growth summary in Arabic."
            },
            summaryEn: {
              type: Type.STRING,
              description: "One short reassuring growth summary in English."
            }
          },
          required: ["directiveAr", "directiveEn", "summaryAr", "summaryEn"]
        }
      }
    });

    res.json(JSON.parse(result.text || "{}"));
  } catch (err: any) {
    console.error("Gemini Advice Error:", err.message);
    res.status(500).json({ error: err.message || "Failed to contact AI service" });
  }
});

// ── API: Gemini Drone Image Scan ──────────────────────────────────────────────
app.post("/api/gemini/drone-scan", async (req, res) => {
  try {
    const { base64Image } = req.body;
    if (!base64Image) {
      return res.status(400).json({ error: "Missing image attachment" });
    }

    const ai = getGeminiClient();
    const mediaPart = {
      inlineData: {
        data: base64Image.replace(/^data:image\/\w+;base64,/, ""),
        mimeType: "image/jpeg"
      }
    };

    const textPrompt = {
      text: "Diagnose this agricultural plant/field drone aerial photograph. Determine if there are specific diseases (e.g., leaf rust, root rot), pest infestation, nitrogen/water deficiency, or if it is healthy (Green). Provide the diagnosis, classification into safe/warning/infected, and treatment recommendations in both Arabic and English."
    };

    const result = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: { parts: [mediaPart, textPrompt] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            diagnosisAr: { type: Type.STRING, description: "Detailed diagnosis summary in Arabic." },
            diagnosisEn: { type: Type.STRING, description: "Detailed diagnosis summary in English." },
            healthStatus: {
              type: Type.STRING,
              description: "Must be: Healthy (for safe green), Warning (for yellow areas requiring care), or Infected (for red affected zones)."
            },
            typeOfInjuryAr: { type: Type.STRING, description: "Short disease name or issue in Arabic." },
            typeOfInjuryEn: { type: Type.STRING, description: "Short disease name or issue in English." },
            recommendationAr: { type: Type.STRING, description: "Treatment steps in Arabic." },
            recommendationEn: { type: Type.STRING, description: "Treatment steps in English." }
          },
          required: [
            "diagnosisAr", "diagnosisEn", "healthStatus",
            "typeOfInjuryAr", "typeOfInjuryEn", "recommendationAr", "recommendationEn"
          ]
        }
      }
    });

    res.json(JSON.parse(result.text || "{}"));
  } catch (err: any) {
    console.error("Gemini Drone Scan Error:", err.message);
    res.status(500).json({ error: err.message || "Failed to analyze agricultural image" });
  }
});

// ── Static files / Vite dev server ────────────────────────────────────────────
async function runServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[ASFS] Frontend server running on http://0.0.0.0:${PORT}`);
    console.log(`[ASFS] Backend API proxy → ${BACKEND_URL}`);
  });
}

runServer();
