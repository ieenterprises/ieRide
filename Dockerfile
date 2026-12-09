# Multi-stage Dockerfile for ieRide (Frontend + Backend + Socket.IO)

FROM node:20-alpine AS frontend-builder
WORKDIR /app/Frontend
COPY Frontend/package*.json ./
RUN npm ci
COPY Frontend/ ./
ARG VITE_SERVER_URL=""
ARG VITE_ENVIRONMENT=production
ARG VITE_RIDE_TIMEOUT=90000
ARG VITE_GOOGLE_MAPS_API=""
ENV VITE_SERVER_URL=$VITE_SERVER_URL
ENV VITE_ENVIRONMENT=$VITE_ENVIRONMENT
ENV VITE_RIDE_TIMEOUT=$VITE_RIDE_TIMEOUT
ENV VITE_GOOGLE_MAPS_API=$VITE_GOOGLE_MAPS_API
RUN npm run build

FROM node:20-alpine AS backend-deps
WORKDIR /app/Backend
COPY Backend/package*.json ./
RUN npm ci --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data
ENV UPLOAD_DIR=/app/data/uploads

RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
  && mkdir -p /app/data/uploads \
  && chown -R appuser:appgroup /app

COPY --from=backend-deps /app/Backend/node_modules ./Backend/node_modules
COPY Backend/ ./Backend/
COPY --from=frontend-builder /app/Frontend/dist ./Frontend/dist

USER appuser
EXPOSE 3000

CMD ["node", "Backend/server.js"]
