# Production Dockerfile for Portal Forecaster Backend
FROM node:20-alpine

# Install system dependencies for pdf-poppler (PDF to Image conversion)
RUN apk add --no-cache poppler-utils

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install --production

# Copy source code
COPY . .

# Ensure upload directories exist
RUN mkdir -p uploads/pdfs uploads/pngs uploads/ttd

EXPOSE 8000

CMD ["node", "index.js"]
