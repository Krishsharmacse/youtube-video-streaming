# YouTube Watch Party — Project Summary Report

## 1. Overview
This project implements a real-time **YouTube Watch Party** system using a monorepo architecture with a **React + TypeScript + Vite** frontend, an **Express + Socket.IO** WebSocket gateway, a **BullMQ + Redis** worker/queue layer, and **PostgreSQL** for durable storage.

---

## 2. What Was Built

### A. Architecture & Database Schema
- **[architecture.md](architecture.md)**: Full system architecture, OOP class diagrams, BullMQ worker/queue design, PostgreSQL DDL, Redis keyspace schema, RBAC matrix, WebSocket event contracts, and drift-compensation strategy.
- **[db/migrations/001_init.sql](db/migrations/001_init.sql)**: PostgreSQL enums (`room_role`, `play_status`, `participant_status`, `request_action_type`, `request_status`) and tables (`users`, `rooms`, `room_participants`, `playback_state`, `playback_requests`, `chat_messages`, `room_audit_logs`).
- **[apps/server/src/db/migrate.ts](apps/server/src/db/migrate.ts)**: Idempotent migration runner (`npm run db:migrate`) that auto-creates the `watchparty` database if missing and tracks applied migrations in `schema_migrations`.

### B. Shared Contracts (`@watchparty/shared`)
- **[packages/shared/src/roles.ts](packages/shared/src/roles.ts)**: Role schemas (`HOST`, `MODERATOR`, `PARTICIPANT`, `VIEWER`) and RBAC helpers (`canControlPlayback`, `canReviewRequests`, `canManageRoles`, `canRemoveParticipants`, `canTransferHost`).
- **[packages/shared/src/events.ts](packages/shared/src/events.ts)**: Zod payload schemas, `extractYouTubeVideoId` (supports standard URLs, `youtu.be`, `/shorts/`, `/embed/`, `/live/`, and 11-char IDs), `WS_EVENTS`, and DTOs.
- **[packages/shared/src/queues.ts](packages/shared/src/queues.ts)** & **[packages/shared/src/redisKeys.ts](packages/shared/src/redisKeys.ts)**: BullMQ queue names (`QUEUE_NAMES`), typed job payloads, and centralized `RedisKeys`.

### C. Backend Gateway & Domain Services (`@watchparty/server`)
- **OOP Domain Layer**:
  - `Room` ([Room.ts](apps/server/src/domain/Room.ts)), `Participant` ([Participant.ts](apps/server/src/domain/Participant.ts)), `PlaybackState` ([PlaybackState.ts](apps/server/src/domain/PlaybackState.ts)), `RoomManager` ([RoomManager.ts](apps/server/src/domain/RoomManager.ts)), and `AppError` ([errors.ts](apps/server/src/domain/errors.ts)).
- **Redis & Postgres Clients**:
  - `PostgresClient` ([postgres.ts](apps/server/src/db/postgres.ts)) and `UPDATE_PLAYBACK_LUA` ([redis.ts](apps/server/src/db/redis.ts)) for atomic monotonic `version` increments on playback updates.
- **Services & Queue Producer**:
  - `QueueProducer` ([QueueProducer.ts](apps/server/src/queues/QueueProducer.ts)) — debounced `FLUSH_PLAYBACK_STATE`, `SYNC_PARTICIPANT_STATUS`, `PERSIST_CHAT_BATCH`, `EXPIRE_CHANGE_REQUEST`, `HOST_DISCONNECT_GRACE`, `CLOSE_IDLE_ROOM`, and `AUDIT_EVENT`.
  - `AccessControlService`, `PlaybackSyncService`, `RoomService`, `ApprovalService`, and `ChatService`.
- **HTTP & WebSocket Gateway**:
  - `TokenService` ([token.ts](apps/server/src/auth/token.ts)) for JWT session signing/verification.
  - REST routes ([api.ts](apps/server/src/routes/api.ts)): `/healthz`, `/readyz`, `POST /api/auth/guest`, `POST /api/rooms`, `GET /api/rooms/:roomCode`, `GET /api/rooms/:roomId/messages`.
  - `SocketServer` ([SocketServer.ts](apps/server/src/ws/SocketServer.ts)) with `@socket.io/redis-adapter`, `RateLimiter` ([RateLimiter.ts](apps/server/src/ws/RateLimiter.ts)), and `MessageHandler` ([MessageHandler.ts](apps/server/src/ws/MessageHandler.ts)).

### D. Standalone BullMQ Worker Service (`@watchparty/worker`)
- **`StatePersistenceWorker`** ([StatePersistenceWorker.ts](apps/worker/src/workers/StatePersistenceWorker.ts)): Flushes Redis playback state to PostgreSQL with `WHERE playback_state.version < EXCLUDED.version`, syncs participant status, and batch-inserts chat messages.
- **`ApprovalTimeoutWorker`** ([ApprovalTimeoutWorker.ts](apps/worker/src/workers/ApprovalTimeoutWorker.ts)): Expires pending participant requests after TTL and notifies rooms via Redis Pub/Sub.
- **`RoomLifecycleWorker`** ([RoomLifecycleWorker.ts](apps/worker/src/workers/RoomLifecycleWorker.ts)): Auto-transfers Host to the highest-priority online Moderator/Participant after disconnect grace or closes idle rooms.
- **`AuditLogWorker`** ([AuditLogWorker.ts](apps/worker/src/workers/AuditLogWorker.ts)) & **`DeadLetterRouter`** ([DeadLetterRouter.ts](apps/worker/src/DeadLetterRouter.ts)).

### E. Frontend (`@watchparty/web`)
- **Home & Room Pages**: [HomePage.tsx](apps/web/src/pages/HomePage.tsx) (create room / join via code or `?room=CODE` invite link) and [WatchRoomPage.tsx](apps/web/src/pages/WatchRoomPage.tsx) (Host/Moderator playback bar with `-10s`, `Play`, `Pause`, `+10s`, `Seek`, and `Load`).
- **YouTube Player**: [YouTubePlayer.tsx](apps/web/src/components/YouTubePlayer.tsx) — YouTube IFrame API wrapper with `0.8s` drift compensation, `isApplyingRemoteRef` loop suppression, 500 ms native scrub detection for Host/Moderator, `onReady` sync, embed error reporting, and a read-only overlay for Participants/Viewers.
- **Collaboration & RBAC**: [ParticipantList.tsx](apps/web/src/components/ParticipantList.tsx) (role badges, assign role, transfer Host, remove user), [ApprovalInbox.tsx](apps/web/src/components/ApprovalInbox.tsx) (Participant change requests + Host/Mod Approve/Reject), and [ChatPanel.tsx](apps/web/src/components/ChatPanel.tsx) (chat + emoji reactions).

---

## 3. Issues Resolved During Setup & Testing
1. **BullMQ `updateData` Union Type**: Narrowed `existing as Job<PersistenceJob>` in `QueueProducer.ts`.
2. **Root `.env` Loading**: Updated `migrate.ts`, `apps/server/src/config/env.ts`, and `apps/worker/src/config.ts` to resolve the repo-root `.env` when run via npm workspaces.
3. **ZodError `.issues`**: Updated `api.ts` and `MessageHandler.ts` to use `err.issues` instead of `err.errors`.
4. **PostgreSQL Parameter Cast in Worker**: Added `$3::room_role`, `$4::participant_status`, and `$4::text = 'ACTIVE'` casts in `StatePersistenceWorker.ts` to fix `inconsistent types deduced for parameter $4`.
5. **Frontend `Invalid roomId` & YouTube Player Init**: Guarded room socket emitters with `roomIdRef` in `useWatchPartySocket.ts`, fixed `onReady` vs `sync_state` race and `16:9` container sizing in `YouTubePlayer.tsx`.

---

## 4. Verification Status
- `npm run typecheck`: Passed across `@watchparty/shared`, `@watchparty/server`, `@watchparty/worker`, and `@watchparty/web`.
- `npm test`: Passed 7/7 unit tests (`4` in `@watchparty/server`, `3` in `@watchparty/worker`).
- `npm run build:web`: Passed (`vite build` generated `dist/index.html` and `dist/assets/*`).
- Local DB & Redis: `npm run db:migrate` created `watchparty` and applied `001_init.sql`; `apps/server` started on port `4000` and WSL Redis (`127.0.0.1:6379`) responded `PONG`.

---

## 5. Remaining Steps
- Public deployment (Render / Railway / Vercel) and adding the live URL + setup guide to `README.md`.
