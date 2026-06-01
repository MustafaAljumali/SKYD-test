# ══════════════════════════════════════════════════════════════════════════════
# ASFS Frontend — Production Dockerfile
# Multi-stage: builder (Vite build) → slim Node.js runtime
# ══════════════════════════════════════════════════════════════════════════════

# ── Stage 1: Build Vite app ───────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --frozen-lockfile

COPY . .

# بناء الواجهة الأمامية (Vite) + بناء السيرفر (esbuild)
RUN npm run build

# ── Stage 2: Runtime ──────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime

LABEL maintainer="ASFS Team"
LABEL description="ASFS Frontend — React Dashboard + Express API Gateway"

WORKDIR /app

# نسخ ملفات npm للإنتاج فقط
COPY package.json package-lock.json ./
RUN npm ci --frozen-lockfile --omit=dev

# نسخ نتيجة البناء من المرحلة الأولى
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/firebase-applet-config.json ./firebase-applet-config.json

# تثبيت wget للـ healthcheck
RUN apk add --no-cache wget

EXPOSE 3000

ENV NODE_ENV=production

CMD ["node", "dist/server.cjs"]
