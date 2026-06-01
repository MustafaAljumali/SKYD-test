# 🌾 ASFS — نظام الزراعة الذكية التكيفي
## Adaptive Smart Farming System

نظام متكامل لإدارة المزارع الذكية يضم:
- **لوحة تحكم ويب** (React + Firebase + Gemini AI)
- **خادم API** (FastAPI + PostgreSQL + YOLOv8)
- **نشر Docker** كامل

---

## 🚀 التشغيل السريع

### المتطلبات
- Docker + Docker Compose
- مفتاح Gemini AI (من [Google AI Studio](https://aistudio.google.com))
- مفتاح OpenWeatherMap (من [openweathermap.org](https://openweathermap.org/api))

### الخطوات

**1. تعديل ملف الإعداد:**
```bash
# عدّل الملف الرئيسي وضع المفاتيح
nano .env
```

أضف مفتاح Gemini:
```
GEMINI_API_KEY=AIza...
```

**2. تشغيل المشروع:**
```bash
docker compose up -d
```

**3. فتح التطبيق:**
- الواجهة الأمامية: http://localhost:3000
- API Docs: http://localhost:8000/docs
- pgAdmin (dev): `docker compose --profile dev up` → http://localhost:5050

---

## 🔑 إعداد المفاتيح من داخل التطبيق

بعد تسجيل الدخول في التطبيق، توجّه إلى إعدادات المزرعة وأدخل:

| المفتاح | المصدر |
|---------|--------|
| OpenWeatherMap API Key | https://openweathermap.org/api (مجاني) |
| MQTT Broker URL | خادم MQTT الخاص بالمزرعة (اختياري) |
| Sensor REST Endpoint | نقطة الاتصال بالمستشعرات (اختياري) |

> **ملاحظة:** مفتاح Gemini يُعدّ مرة واحدة فقط في ملف `.env`، ولا يحتاج إدخاله يدوياً في التطبيق.

---

## 📁 هيكل المشروع

```
asfs/
├── frontend/          ← React Dashboard + Express Server
│   ├── src/           ← كود React
│   ├── server.ts      ← Express API Gateway
│   ├── firebase-applet-config.json  ← Firebase (مُعدّ مسبقاً)
│   └── Dockerfile
├── backend/           ← FastAPI + YOLOv8
│   ├── app/           ← كود Python
│   ├── models/        ← ضع نموذج YOLOv8 هنا
│   └── Dockerfile
├── docker-compose.yml ← تشغيل المشروع كله
└── .env               ← الإعدادات الرئيسية
```

---

## 🤖 نموذج YOLOv8 (كشف الأمراض)

لاستخدام ميزة كشف الأمراض بالطائرات المسيّرة، ضع ملف النموذج في:
```
backend/models/yolov8_crop_disease.pt
```

إذا لم يكن النموذج متوفراً، تعمل جميع الميزات الأخرى بشكل طبيعي.

---

## 🛠️ التطوير المحلي (بدون Docker)

**الباكند:**
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env  # عدّل الإعدادات
uvicorn app.main:app --reload --port 8000
```

**الفرونت:**
```bash
cd frontend
npm install
cp .env.example .env  # أضف GEMINI_API_KEY
npm run dev
```

---

## 📡 نقاط API الرئيسية

| المسار | الوصف |
|--------|-------|
| `GET /api/v1/health` | حالة الخادم |
| `GET /api/v1/sensors/` | بيانات المستشعرات |
| `POST /api/v1/sensors/` | إضافة قراءة مستشعر |
| `GET /api/v1/irrigation/` | سجل الري |
| `POST /api/v1/irrigation/` | تسجيل عملية ري |
| `POST /api/v1/detections/` | رفع صورة لكشف الأمراض |
| `WS /api/v1/ws/{client_id}` | WebSocket للبيانات اللحظية |
| `GET /docs` | توثيق Swagger الكامل |
