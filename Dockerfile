# Multi-stage Dockerfile for Hugging Face Spaces (Docker SDK, port 7860, UID 1000).
# Builds the React SPA and serves it together with FastAPI, Nmap, and Playwright Chromium.

# --- Stage 1: Build React/Vite frontend ---
FROM node:22-slim AS frontend-build
WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# --- Stage 2: Python 3.13 + FastAPI + Nmap + Playwright Chromium ---
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    STATIC_DIR=/app/static \
    DATABASE_URL=sqlite:////app/data/platform.db

# Install Nmap and system utilities needed by scanners
RUN apt-get update && apt-get install -y --no-install-recommends \
    nmap \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && playwright install --with-deps chromium \
    && chmod -R o+rx /ms-playwright

COPY backend/ ./
COPY --from=frontend-build /build/frontend/dist /app/static

# Hugging Face Spaces runs containers as UID 1000
RUN useradd -m -u 1000 user \
    && mkdir -p /app/data /app/backend/uploads /app/backend/reports \
    && chown -R user:user /app

USER user

EXPOSE 7860

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]
