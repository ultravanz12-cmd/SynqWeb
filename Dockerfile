# syntax=docker/dockerfile:1

# ---- Stage 1: Build Tailwind CSS assets ----
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY frontend ./frontend
# Tailwind scans public/ for class names (see frontend/css/input.css)
COPY public ./public
RUN npm run build:css

# ---- Stage 2: Production runtime ----
FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY backend ./backend
COPY public ./public
COPY frontend ./frontend
COPY --from=builder /app/frontend/styles.css ./frontend/styles.css

RUN chown -R node:node /app
USER node

EXPOSE 3001
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/health').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"

CMD ["node", "backend/server.js"]

