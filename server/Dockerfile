# Production Dockerfile for Portal Forecaster Backend
FROM node:20-alpine

# Install system dependencies for pdf-poppler (pdftocairo) and Puppeteer (Chromium)
RUN apk add --no-cache \
    poppler-utils \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont

# Use system Chromium instead of downloading glibc-based Chrome
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

WORKDIR /app

# Copy package files and install production dependencies
COPY package*.json ./
RUN npm ci --omit=dev

# Copy source code
COPY . .

# Ensure upload directories exist
RUN mkdir -p uploads/pdfs uploads/pngs uploads/ttd uploads/atmos_cache

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8000/api/health >/dev/null 2>&1 || exit 1

CMD ["node", "index.js"]
