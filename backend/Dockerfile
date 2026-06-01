# ══════════════════════════════════════════════════════════════════════════════
# ASFS Backend — Production Dockerfile
# Multi-stage build: builder → slim runtime
# ══════════════════════════════════════════════════════════════════════════════

# ── Stage 1: Build dependencies ───────────────────────────────────────────────
FROM python:3.12-slim AS builder

WORKDIR /build

# System dependencies for OpenCV and asyncpg
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        libpq-dev \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Install Python packages into a prefix
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install --prefix=/install --no-cache-dir -r requirements.txt

# ── Stage 2: Runtime image ────────────────────────────────────────────────────
FROM python:3.12-slim AS runtime

LABEL maintainer="ASFS Team"
LABEL description="Adaptive Sovereign Farm System — Drone Backend"

# Runtime system libs only
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq5 \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Non-root user for security
RUN groupadd -r asfs && useradd -r -g asfs -d /app asfs

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /install /usr/local

# Copy application source
COPY --chown=asfs:asfs app/ ./app/
COPY --chown=asfs:asfs models/ ./models/

# Create log and model directories
RUN mkdir -p logs models && chown -R asfs:asfs /app

USER asfs

# Expose API port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/v1/health')" || exit 1

# ── Production entrypoint — Uvicorn with multiple workers ─────────────────────
CMD ["sh", "-c", \
     "uvicorn app.main:app \
      --host 0.0.0.0 \
      --port 8000 \
      --workers ${WORKERS:-4} \
      --loop uvloop \
      --http httptools \
      --log-level info \
      --access-log \
      --proxy-headers \
      --forwarded-allow-ips='*'"]
