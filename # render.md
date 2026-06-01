# render.yaml

# تعريف الخدمات لنشر مشروع ASFS على Render

services:

# خدمة قاعدة البيانات PostgreSQL

- type: pserv
  name: postgres
  image: postgres:16-alpine
  envVars:
  - key: POSTGRES_USER
    value: asfs
  - key: POSTGRES_PASSWORD
    value: asfs_secret_2024
  - key: POSTGRES_DB
    value: asfs_db
    disk:
    name: postgres-data
    mountPath: /var/lib/postgresql/data
    sizeGB: 10
    healthCheckPath: /api/v1/health # Render uses this for health checks
    ports:
  - port: 5432
    protocol: tcp
    public: false

# خدمة الواجهة الخلفية (FastAPI Backend)

- type: web
  name: api
  buildCommand: docker build -t asfs_api -f backend/Dockerfile .
  startCommand: uvicorn app.main:app --host 0.0.0.0 --port 8000
  envVars:
  - key: POSTGRES_HOST
    value: postgres # اسم خدمة PostgreSQL في Render
  - key: POSTGRES_USER
    value: asfs
  - key: POSTGRES_PASSWORD
    value: asfs_secret_2024
  - key: POSTGRES_DB
    value: asfs_db
  - key: SECRET_KEY
    generateValue: true # Render يمكنه توليد مفتاح سري لك
  - key: YOLO_MODEL_PATH
    value: /app/models/yolov8_crop_disease.pt # المسار داخل الحاوية
  - key: YOLO_CONFIDENCE_THRESHOLD
    value: 0.45
  - key: YOLO_IOU_THRESHOLD
    value: 0.45
  - key: MAX_IMAGE_SIZE_MB
    value: 10
  - key: GEMINI_API_KEY # هذا هو مفتاح Gemini للباكند
    sync: false # سيتم إدخاله يدوياً في لوحة تحكم Render
  - key: ALLOWED_ORIGINS
    value: https://asfs-frontend.onrender.com,http://localhost:3000 # استبدل بالرابط الفعلي للفرونت إند بعد النشر
    healthCheckPath: /api/v1/health
    ports:
  - port: 8000
    protocol: http
    public: true
  # يجب أن تكون مجلدات models و logs موجودة في سياق البناء
  # Render يتعامل مع الملفات بشكل مختلف عن Docker Compose المحلي
  # يفضل تضمين النموذج في صورة Docker أو تحميله عند التشغيل

# خدمة الواجهة الأمامية (React/Express Frontend )

- type: web
  name: frontend
  buildCommand: docker build -t asfs_frontend -f frontend/Dockerfile .
  startCommand: node dist/server.cjs
  envVars:
  - key: NODE_ENV
    value: production
  - key: BACKEND_URL
    value: http://api:8000 # اسم خدمة الباكند في Render
  - key: GEMINI_API_KEY # هذا هو مفتاح Gemini للفرونت إند
    sync: false # سيتم إدخاله يدوياً في لوحة تحكم Render
  - key: PORT
    value: 3000
    ports:
  - port: 3000
    protocol: http
    public: true
