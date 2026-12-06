FROM node:22-alpine AS builder
WORKDIR /app

# Copy root & workspace manifests
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json ./packages/shared/
COPY backend/server/package.json backend/server/tsconfig.json ./backend/server/
COPY backend/worker/package.json backend/worker/tsconfig.json ./backend/worker/
COPY frontend/package.json ./frontend/

RUN npm ci --ignore-scripts

# Copy source files
COPY packages/shared/src ./packages/shared/src
COPY backend/server/src ./backend/server/src
COPY backend/worker/src ./backend/worker/src
COPY backend/db ./backend/db

# Build shared, server, and worker
RUN npm run build:shared && npm run build:server && npm run build:worker

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/backend ./backend

EXPOSE 4000

# Default runs the WebSocket/HTTP gateway; set CMD ["npm", "--workspace=@watchparty/worker", "run", "start"] for worker
CMD ["npm", "--workspace=@watchparty/server", "run", "start"]
