# YouTube Watch Party System

A real-time, room-based YouTube Watch Party platform built with **React + TypeScript + Vite**, **Node.js + Express + Socket.IO**, **BullMQ + Redis**, and **PostgreSQL**.

- **Live Frontend (Vercel)**: https://youtube-watch-party-ivory.vercel.app/
- **Live Backend API / WebSocket (Render)**: https://youtube-video-streaming.onrender.com

## Key Features
- **Real-Time YouTube Synchronization**: Play, pause, seek, native timeline scrub, `-10s`/`+10s` skip, playback speed (`0.5x`–`2x`), keyboard shortcuts (`Space`/`K`, `J`/`ArrowLeft`, `L`/`ArrowRight`), and video changes synced across all participants with clock-offset estimation and `0.8s` drift compensation.
- **Premium Streaming & Social UI**:
  - Midnight charcoal + electric indigo theme with 70/30 desktop split and responsive mobile Chat/Participants tabs.
  - Custom fullscreen mode for all roles, interactive progress slider with remaining time, local volume/mute, Quick Pick video shelf, Discord-style chat with emoji picker & reactions, and toast/confirmation dialogs.
- **Role-Based Access Control (RBAC)**:
  - `HOST`: Full playback control, assign roles (`MODERATOR`, `PARTICIPANT`, `VIEWER`), remove/ban participants, transfer Host, approve/reject change requests.
  - `MODERATOR`: Playback control and approve/reject participant requests.
  - `PARTICIPANT` / `VIEWER`: Watch in sync (controls locked) and submit change requests (`PLAY`, `PAUSE`, `SEEK`, `CHANGE_VIDEO`) to the Approval Inbox.
- **Authentication & 2FA**:
  - **Register & Login** with `scrypt` password hashing, **Nodemailer 2FA Email OTP** (5-minute Redis TTL; logs to console in dev when SMTP is not configured), `✓ Verified` badge, and **JWT** sessions.
  - **Guest Sign-In** option for quick room joining.
- **Rate Limiting & Concurrency Control**:
  - Atomic Redis Lua **Token Bucket** rate limiter keyed by `ip:deviceId` (+ `userId` when authenticated) on both WebSocket events (`15 / 5s`) and HTTP auth/room endpoints (`5–10 / 60s`).
  - Atomic Redis Lua monotonic `version` increments (`UPDATE_PLAYBACK_LUA`) + PostgreSQL optimistic version guards (`WHERE playback_state.version < EXCLUDED.version`).
- **Horizontal Scalability**: Stateless Socket.IO gateway nodes with `@socket.io/redis-adapter`, Redis Pub/Sub, PostgreSQL connection pooling, and Nginx `ip_hash` load balancing (`nginx.conf` + `docker-compose.scale.yml`).

---

## Folder Structure

```text
web3task/
├── frontend/                     # React + TypeScript + Vite client
│   ├── src/
│   │   ├── components/           # TopNavigation, YouTubePlayer, VideoPlayerControls, ParticipantList, ChatPanel, ApprovalInbox, InviteDialog, LeaveRoomDialog, ToastProvider
│   │   ├── hooks/                # useWatchPartySocket (Socket.IO + clock sync)
│   │   ├── lib/                  # REST API client + device ID
│   │   ├── pages/                # HomePage (Login/Register/2FA/Guest), WatchRoomPage
│   │   └── styles.css            # Midnight charcoal + electric indigo design system
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── server/                   # Express + Socket.IO Gateway & Domain Services
│   │   └── src/
│   │       ├── auth/             # TokenService (JWT)
│   │       ├── config/           # Zod-validated env config (supports SMTP_PASS & SMTP_PASSWORD)
│   │       ├── db/               # PostgresClient (SSL-ready), Redis clients + Lua scripts, migrate.ts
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
├── markdownfiles/                # CONCURRENCY.md, SUMMARY.md
├── architecture.md               # System architecture, diagrams, and schemas
├── docker-compose.yml            # Local Postgres + Redis
├── docker-compose.scale.yml      # Multi-instance scaled cluster + Nginx LB
├── nginx.conf                    # Sticky-session WebSocket load balancer
└── package.json                  # npm workspaces root
```

---

## Local Setup & Run

### 1. Prerequisites
- **Node.js 20+**
- **PostgreSQL 14+** (or Supabase)
- **Redis 7+** (or Upstash / WSL2 `redis-server`)

### 2. Configure Environment
Copy `.env.example` to `.env` and set your PostgreSQL, Redis, and optional SMTP credentials:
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

## Production & Cloud Infrastructure
- **Frontend (Vercel)**: `frontend/` deployed at https://youtube-watch-party-ivory.vercel.app/ (`VITE_API_URL`, `VITE_WS_URL`).
- **Backend (Docker on Render)**: `Dockerfile` builds and runs `backend/server` (and `backend/worker`) at https://youtube-video-streaming.onrender.com.
- **Database (Supabase)**: Managed PostgreSQL (`DATABASE_URL` with SSL) storing users, rooms, participants, playback state, approval requests, chat messages, and audit logs.
- **Cache, Pub/Sub & Queues (Upstash)**: Managed TLS Redis (`REDIS_URL`) powering hot room state, atomic Lua playback/rate-limit scripts, `@socket.io/redis-adapter`, and BullMQ queues.
- **Multi-instance Docker (Local/Self-Hosted)**: `docker compose -f docker-compose.scale.yml up -d` (runs `nginx` load balancer on port `4000` across `server-1`, `server-2`, `worker`, `postgres`, and `redis`).
