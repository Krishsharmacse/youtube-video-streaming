# YouTube Watch Party System

A real-time, room-based YouTube Watch Party platform built with **React + TypeScript + Vite**, **Node.js + Express + Socket.IO**, **BullMQ + Redis**, and **PostgreSQL**.

## Key Features
- **Real-Time YouTube Synchronization**: Play, pause, seek, native timeline scrub, `-10s`/`+10s` skip, and video changes synced across all participants with clock-offset estimation and `0.8s` drift compensation.
- **Role-Based Access Control (RBAC)**:
  - `HOST`: Full playback control, assign roles (`MODERATOR`, `PARTICIPANT`, `VIEWER`), remove/ban participants, transfer Host, approve/reject change requests.
  - `MODERATOR`: Playback control and approve/reject participant requests.
  - `PARTICIPANT` / `VIEWER`: Watch in sync (controls locked) and submit change requests (`PLAY`, `PAUSE`, `SEEK`, `CHANGE_VIDEO`) to the Approval Inbox.
- **Authentication & 2FA**:
  - **Register & Login** with `scrypt` password hashing, **Nodemailer 2FA Email OTP** (5-minute Redis TTL; logs to console in dev when SMTP is not configured), and **JWT** sessions.
  - **Guest Sign-In** option for quick room joining.
- **Chat & Reactions**: Live room chat (batched to PostgreSQL via BullMQ) and real-time emoji reactions.
- **Rate Limiting & Concurrency Control**:
  - Atomic Redis Lua **Token Bucket** rate limiter on both WebSocket events (`15 / 5s` per socket) and HTTP auth/room endpoints (`5–10 / 60s`).
  - Atomic Redis Lua monotonic `version` increments (`UPDATE_PLAYBACK_LUA`) + PostgreSQL optimistic version guards (`WHERE playback_state.version < EXCLUDED.version`).
- **Horizontal Scalability**: Stateless Socket.IO gateway nodes with `@socket.io/redis-adapter`, Redis Pub/Sub, PostgreSQL connection pooling, and Nginx `ip_hash` load balancing (`nginx.conf` + `docker-compose.scale.yml`).

---

## Folder Structure

```text
web3task/
├── frontend/                     # React + TypeScript + Vite client
│   ├── src/
│   │   ├── components/           # YouTubePlayer, ParticipantList, ApprovalInbox, ChatPanel
│   │   ├── hooks/                # useWatchPartySocket (Socket.IO + clock sync)
│   │   ├── lib/                  # REST API client
│   │   └── pages/                # HomePage (Login/2FA/Register/Guest), WatchRoomPage
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── server/                   # Express + Socket.IO Gateway & Domain Services
│   │   └── src/
│   │       ├── auth/             # TokenService (JWT)
│   │       ├── config/           # Zod-validated env config
│   │       ├── db/               # PostgresClient, Redis clients + Lua scripts, migrate.ts
│   │       ├── domain/           # OOP classes: Room, Participant, PlaybackState, RoomManager
│   │       ├── queues/           # QueueProducer (BullMQ)
│   │       ├── routes/           # REST API (/api/auth/*, /api/rooms/*, /healthz, /readyz)
│   │       ├── services/         # AuthService, EmailService, RoomService, PlaybackSyncService, ApprovalService, ChatService, AccessControlService
│   │       └── ws/               # SocketServer, MessageHandler, RateLimiter (Token Bucket)
│   ├── worker/                   # Standalone BullMQ Worker Process
│   │   └── src/
│   │       ├── workers/          # StatePersistenceWorker, ApprovalTimeoutWorker, RoomLifecycleWorker, AuditLogWorker
│   │       └── DeadLetterRouter.ts
│   └── db/
│       └── migrations/           # 001_init.sql
├── packages/
│   └── shared/                   # Shared Zod schemas, RBAC helpers, WS events, Queue types, Redis keys
├── architecture.md               # Detailed architecture, diagrams, and schemas
├── docker-compose.yml            # Local Postgres + Redis
├── docker-compose.scale.yml      # Multi-instance scaled cluster + Nginx LB
├── nginx.conf                    # Sticky-session WebSocket load balancer
└── package.json                  # npm workspaces root
```

---

## Local Setup & Run

### 1. Prerequisites
- **Node.js 20+**
- **PostgreSQL 14+**
- **Redis 7+** (or WSL2 `redis-server` / Docker)

### 2. Configure Environment
Copy `.env.example` to `.env` and set your PostgreSQL password and Redis URL:
```env
DATABASE_URL=postgresql://postgres:<YOUR_PASSWORD>@localhost:5432/watchparty
REDIS_URL=redis://127.0.0.1:6379
JWT_SECRET=dev-watchparty-secret-change-in-production-32chars
```

### 3. Install, Migrate & Start
```powershell
npm install
npm run db:migrate
```

Run in 3 terminals:
```powershell
npm run dev:server
```
```powershell
npm run dev:worker
```
```powershell
npm run dev:web
```
Open `http://localhost:5173`.

---

## Scripts
- `npm run build` — Build `shared`, `server`, `worker`, and `frontend`.
- `npm run typecheck` — Typecheck all 4 workspaces.
- `npm test` — Run unit tests for `server` and `worker`.
- `npm run db:migrate` — Apply SQL migrations in `backend/db/migrations/`.

## Production / Horizontal Scaling
- **Multi-instance Docker**: `docker compose -f docker-compose.scale.yml up -d` (runs `nginx` load balancer on port `4000` across `server-1`, `server-2`, `worker`, `postgres`, and `redis`).
- **Cloud Deployment**: Deploy `frontend/` to Vercel/Netlify (`VITE_API_URL`, `VITE_WS_URL`) and `backend/server` + `backend/worker` to Render or Railway with managed PostgreSQL and Redis.
