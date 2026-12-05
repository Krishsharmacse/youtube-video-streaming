# YouTube Watch Party: Architecture and Schema (v2)
 
## 1. Overview
 
Rooms where a **Host** and **Moderators** control shared YouTube playback, and **Participants** watch in sync and request changes.
 
**Rules that drive the design**
 
1. The server is the authority for roles and playback state.
2. Playback events go through Redis only. They never wait on a queue or PostgreSQL.
3. Membership, roles, bans and approval decisions are written to PostgreSQL **synchronously**.
4. Snapshots, chat history, audit logs and timers go through **queues**.
5. Any gateway instance can serve any event; no room state lives only in process memory.
 
**Targets (to be load tested):** 1,000+ users, 100+ rooms, 50+ users per room, server processing under 50 ms p95 (network time excluded).
 
## 2. Stack
 
| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, YouTube IFrame Player API |
| API and gateway | Node.js, Express, Socket.IO |
| Fan-out | `@socket.io/redis-adapter`; `@socket.io/redis-emitter` in workers |
| Live state | Redis (`ioredis`, Lua scripts) |
| Queues | BullMQ |
| Database | PostgreSQL (Drizzle or Prisma) |
| Validation | Zod, shared by client and server |
 
## 3. System diagram
 
```mermaid
flowchart LR
  C[Browsers] <-->|HTTPS / WSS| LB[Load balancer]
  LB <--> G[Gateway instances: REST + Socket.IO]
  G --> S[Domain services]
  S <--> R[(Redis: state, adapter)]
  S --> PG[(PostgreSQL)]
  S -->|add jobs| Q[[BullMQ queues]]
  Q --> W[Worker process]
  W --> PG
  W <--> R
  W -->|Redis emitter| R
```
 
## 4. Domain design (OOP)
 
| Class | Responsibility |
|---|---|
| `MessageHandler` | Validate payload, rate limit, call a service, send acknowledgement |
| `Room` | Room rules and transitions; loaded per operation, not cached as authority |
| `Participant` | Identity and role |
| `PlaybackState` | Video, status, position, version, effective time |
| `PermissionPolicy` | The only definition of the permission matrix |
| `RoomService` | Create, join, leave, close, restore from PostgreSQL |
| `PlaybackSyncService` | Run the Lua update, broadcast, schedule snapshot |
| `AccessControlService` | Assign role, remove, transfer host |
| `ApprovalService` | Create, claim, apply and expire requests |
| `ChatService` | Sanitize, broadcast, enqueue |
| `QueueProducer` | The only place jobs are created |
 
## 5. Roles and permissions
 
| Action | Host | Moderator | Participant |
|---|---|---|---|
| Watch, chat | Yes | Yes | Yes |
| Play, pause, seek, change video | Yes | Yes | No |
| Request a change | No need | No need | Yes (max 3 pending) |
| Approve or reject requests | Yes | Yes | No |
| Assign roles, remove, transfer host | Yes | No | No |
 
- The room creator is Host. Everyone else joins as Participant.
- "Viewer" is only a UI alias of Participant.
- Exactly one Host per active room, enforced by a database index.
- Nobody can remove or demote the Host. The Host changes only by transfer or the disconnect rule.
 
## 6. Identity and sessions
 
1. `POST /api/rooms` creates a guest user and room, and returns a signed token.
2. `POST /api/rooms/:code/join` returns a token for a new or returning user.
3. The token (`userId`, `roomId`, expiry) is sent in the Socket.IO handshake.
4. The role is **not** trusted from the token; it is read from Redis on each event.
5. One user may have several sockets (tabs). The user is offline only when the last one closes.
6. Bans are stored in PostgreSQL (`status = 'REMOVED'`) and cached in Redis.
 
Guests can bypass a ban by creating a new identity. Add login to prevent that.
 
## 7. API and WebSocket contract
 
### REST
 
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/rooms` | Create room |
| POST | `/api/rooms/:code/join` | Join room |
| GET | `/api/rooms/:code` | Preview |
| GET | `/api/rooms/:code/messages` | Chat history |
| GET | `/healthz`, `/readyz` | Probes |
 
### Client to server
 
Every event returns `ack({ ok, error?, data? })`. Sender identity comes from the token; a mismatched `roomId` is rejected.
 
| Event | Payload | Role |
|---|---|---|
| `join_room` | `{ roomId, username }` | Valid token, not banned |
| `leave_room` | `{ roomId }` | Member |
| `play`, `pause` | `{ roomId }` | Host, Moderator |
| `seek` | `{ roomId, time }` | Host, Moderator |
| `change_video` | `{ roomId, videoId }` | Host, Moderator |
| `request_change` | `{ roomId, actionType, payload }` | Participant |
| `review_request` | `{ roomId, requestId, decision }` | Host, Moderator |
| `assign_role` | `{ roomId, userId, role }` (`MODERATOR` or `PARTICIPANT`) | Host |
| `remove_participant` | `{ roomId, userId }` | Host, not self |
| `transfer_host` | `{ roomId, userId }` | Host |
| `chat_message` | `{ roomId, body }` | Member |
| `ping_sync` | `{ clientSendMs }` | Member |
 
`play` and `pause` carry no time. The server calculates the position, so a lagging client cannot move the room.
 
### Server to client
 
| Event | Target | Payload |
|---|---|---|
| `sync_state` | Caller or room | `{ videoId, playState, baseTimeSec, playbackRate, serverTimestampMs, version, updatedBy }` |
| `user_joined` | Room | `{ userId, username, role, participants }` |
| `user_left` | Room | `{ userId, username, participants }` |
| `role_assigned` | Room | `{ userId, username, role, participants }` |
| `participant_removed` | Room | `{ userId, participants }` |
| `kicked` | Removed user | `{ roomId, reason }` |
| `change_requested` | Host and Moderators | `{ requestId, requesterId, username, actionType, payload, expiresAtMs }` |
| `request_reviewed` | Room | `{ requestId, status, reviewedBy? }` |
| `chat_message_received` | Room | `{ id, userId, username, body, createdAtIso }` |
| `pong_sync` | Caller | `{ clientSendMs, serverNowMs }` |
 
A host transfer emits `role_assigned` for both users.
 
Host and Moderators join the Socket.IO room `{roomId}.staff`. Update that membership whenever a role changes.
 
## 8. Playback synchronization
 
### Atomic update
 
One Lua script does all of this in a single step:
 
1. Check the actor's current role.
2. Compute the effective position using Redis `TIME`.
3. Apply the command.
4. Increment `version`.
5. Return the new state.
 
This prevents races between instances, including a command arriving just after a demotion.
 
| Command | Result |
|---|---|
| `play` | `PLAYING`, position kept |
| `pause` | `PAUSED`, position frozen at effective time |
| `seek` | New position, status kept |
| `change_video` | New video, position 0, `PLAYING` |
 
### Client rules
 
- Clock offset: `offset = serverNowMs - (clientSendMs + clientReceiveMs) / 2`. Sample on connect and every 30 s; prefer the sample with the lowest round trip.
- Target: `baseTimeSec + (clientNow + offset - serverTimestampMs) / 1000 * playbackRate` when playing, otherwise `baseTimeSec`.
- Ignore any `sync_state` with a version lower than the last applied.
- Every 2 s, seek if drift is above 0.8 s. Skip while buffering or during ads. Tune the threshold in testing.
- Send commands from the app's own controls, not from `onStateChange`. This avoids echo loops.
- Participants get `controls=0`, an overlay and "Request" buttons. The backend check remains the real protection.
- If autoplay is blocked, show "Click to join playback".
- On reconnect, rejoin and apply the returned state.
 
## 9. Flows
 
```mermaid
sequenceDiagram
  participant H as Host
  participant G as Gateway
  participant R as Redis
  participant A as Room
  participant Q as Queue
  participant W as Worker
  participant D as PostgreSQL
  H->>G: seek(time)
  G->>R: Lua: check role, update, version++
  R-->>G: new state
  G-->>A: sync_state
  G-->>H: ack
  G->>Q: schedule snapshot (2 s)
  Q->>W: run job
  W->>R: read latest state
  W->>D: update if version is newer
```
 
### Approval
 
1. `ApprovalService` inserts a `PENDING` row, caches it and notifies staff.
2. It schedules expiry after 60 s.
3. On review, it claims the row: `UPDATE ... SET status = ... WHERE id = $1 AND status = 'PENDING' AND expires_at > now() RETURNING *`.
4. Only the winner of that update applies the action. Two moderators cannot apply it twice.
5. If applying fails, mark the request `FAILED` and report the error.
 
### Host disconnect
 
1. When the host's last socket closes, schedule a 120 s grace job.
2. When it runs, do nothing if the host is back.
3. Otherwise promote the longest-present online Moderator, else Participant.
4. If nobody is online, leave the room to idle cleanup.
 
## 10. Queues and workers
 
| Queue | Job | Timing | Worker action | Attempts |
|---|---|---|---|---|
| `room-persistence` | `FLUSH_PLAYBACK_STATE` | Deduplicated, 2 s delay | Save latest state | 5, exponential |
| `chat-persistence` | `PERSIST_CHAT_MESSAGE` | Immediate | Insert message | 5, exponential |
| `approval-lifecycle` | `EXPIRE_CHANGE_REQUEST` | 60 s delay | Expire if still pending | 3, fixed |
| `room-lifecycle` | `HOST_DISCONNECT_GRACE` | 120 s delay | Promote a new host | 3, exponential |
| `room-lifecycle` | `CLOSE_IDLE_ROOM` | 30 min delay | Close if still empty | 3, exponential |
| `audit-events` | `RECORD_AUDIT` | Immediate | Insert audit row | 5, exponential |
 
### Job contracts
 
```ts
type FlushJob    = { roomId: string };
type ChatJob     = { id: string; roomId: string; userId: string; body: string; createdAtIso: string };
type ExpiryJob   = { requestId: string; roomId: string };
type LifecycleJob =
  | { type: "HOST_DISCONNECT_GRACE"; roomId: string; hostId: string; disconnectSeq: number }
  | { type: "CLOSE_IDLE_ROOM"; roomId: string; emptySeq: number };
type AuditJob = {
  eventId: string; roomId: string;
  actorUserId: string | null; targetUserId: string | null;
  action: "ROOM_CREATED" | "ROLE_ASSIGNED" | "PARTICIPANT_REMOVED" | "HOST_TRANSFERRED"
        | "VIDEO_CHANGED" | "REQUEST_APPROVED" | "REQUEST_REJECTED" | "PERMISSION_DENIED";
  metadata: Record<string, unknown>; occurredAtIso: string;
};
```
 
### Reliability rules
 
- **Snapshot dedup:** use BullMQ deduplication, not a fixed `jobId`:
```ts
queue.add("FLUSH_PLAYBACK_STATE", { roomId }, {
  delay: 2000,
  deduplication: { id: `flush-${roomId}`, ttl: 2000, replace: true },
});
```
  After writing, the worker rereads the version and schedules another flush if it advanced.
- **No `:` in custom job IDs.** BullMQ reserves it.
- **Idempotency:** chat and audit rows use pre-generated UUIDs with `ON CONFLICT DO NOTHING`.
- **Stale timers:** lifecycle jobs compare their sequence number with the current one in Redis.
- **Failures:** retain failed jobs. After the last attempt, copy them to a `dead-letter` queue and alert.
- **Redis:** set `maxmemory-policy noeviction` and enable persistence.
- **Shutdown:** close workers gracefully on `SIGTERM`.
 
## 11. PostgreSQL schema
 
```sql
CREATE TYPE room_role          AS ENUM ('HOST','MODERATOR','PARTICIPANT');
CREATE TYPE play_status        AS ENUM ('PLAYING','PAUSED');
CREATE TYPE participant_status AS ENUM ('ACTIVE','LEFT','REMOVED');
CREATE TYPE request_action     AS ENUM ('PLAY','PAUSE','SEEK','CHANGE_VIDEO');
CREATE TYPE request_status     AS ENUM ('PENDING','APPROVED','REJECTED','EXPIRED','FAILED');
 
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username      VARCHAR(40) NOT NULL,
  email         VARCHAR(255) UNIQUE,
  password_hash TEXT,
  is_guest      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
 
CREATE TABLE rooms (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code      VARCHAR(12) NOT NULL UNIQUE,
  title          VARCHAR(120) NOT NULL DEFAULT 'Watch Party',
  created_by     UUID NOT NULL REFERENCES users(id),
  allow_requests BOOLEAN NOT NULL DEFAULT TRUE,
  max_capacity   INTEGER NOT NULL DEFAULT 100 CHECK (max_capacity > 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at      TIMESTAMPTZ
);
 
CREATE TABLE room_participants (
  room_id   UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      room_role NOT NULL DEFAULT 'PARTICIPANT',
  status    participant_status NOT NULL DEFAULT 'ACTIVE',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at   TIMESTAMPTZ,
  PRIMARY KEY (room_id, user_id)
);
CREATE UNIQUE INDEX one_host_per_room
  ON room_participants(room_id) WHERE role = 'HOST';
 
CREATE TABLE playback_state (
  room_id       UUID PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
  video_id      VARCHAR(11),
  play_state    play_status NOT NULL DEFAULT 'PAUSED',
  base_time_sec DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (base_time_sec >= 0),
  playback_rate DOUBLE PRECISION NOT NULL DEFAULT 1,
  version       BIGINT NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by    UUID REFERENCES users(id)
);
 
CREATE TABLE playback_requests (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id      UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  requester_id UUID NOT NULL REFERENCES users(id),
  action_type  request_action NOT NULL,
  payload      JSONB NOT NULL DEFAULT '{}',
  status       request_status NOT NULL DEFAULT 'PENDING',
  reviewed_by  UUID REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  reviewed_at  TIMESTAMPTZ
);
CREATE INDEX requests_pending
  ON playback_requests(room_id, created_at) WHERE status = 'PENDING';
 
CREATE TABLE chat_messages (
  id         UUID PRIMARY KEY,
  room_id    UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users(id),
  body       VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX chat_room_time ON chat_messages(room_id, created_at DESC);
 
CREATE TABLE room_audit_logs (
  id             UUID PRIMARY KEY,
  room_id        UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  actor_user_id  UUID REFERENCES users(id),
  target_user_id UUID REFERENCES users(id),
  action         VARCHAR(64) NOT NULL,
  metadata       JSONB NOT NULL DEFAULT '{}',
  occurred_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX audit_room_time ON room_audit_logs(room_id, occurred_at DESC);
```
 
The current host is the participant with role `HOST`; it is not duplicated on `rooms`. Transfer host in one transaction: demote the old host to Moderator, then promote the target.
 
Snapshot write: `UPDATE playback_state SET ... WHERE room_id = $1 AND version < $2`.
 
## 12. Redis keys
 
`{id}` is the room ID. Keeping it in braces places a room's keys in one Redis Cluster slot.
 
| Key | Type | Content |
|---|---|---|
| `room:{id}:meta` | Hash | Code, title, settings, sequence numbers |
| `room:{id}:state` | Hash | Authoritative playback state |
| `room:{id}:participants` | Hash | userId to username, role, joined time |
| `room:{id}:sockets:<userId>` | Set | Live socket IDs |
| `room:{id}:banned` | Set | Removed user IDs |
| `room:{id}:requests` | Hash | Pending requests cache |
| `rate:<userId>:<event>` | Counter with TTL | Rate limit |
 
- Refresh TTLs (24 h) while the room is active.
- On a cache miss, rebuild from PostgreSQL and start paused.
- Presence entries need a heartbeat expiry, so a crashed instance does not leave users online.
- For role changes, commit to PostgreSQL first, then update Redis. If the Redis update fails, delete the cached roster so it reloads.
 
## 13. Security
 
- Validate every payload with Zod; accept only valid 11-character video IDs.
- Rate limits per **user**: 15 playback events per 5 s, 5 chat messages per 10 s.
- Restrict CORS and WebSocket origins.
- Render chat as plain text.
- Removal disconnects all of the target's sockets.
 
## 14. Scaling and deployment
 
- Add gateway instances behind a load balancer with the Redis adapter.
- Use sticky sessions, or force the WebSocket transport.
- Scale workers separately and pool database connections.
 
| Component | Hosting |
|---|---|
| Web client | Vercel or Render static site |
| Gateway | Render or Railway web service |
| Worker | Separate service, or inside the gateway for an MVP |
| Redis, PostgreSQL | Managed services |
 
```
NODE_ENV, PORT, CORS_ORIGIN, JWT_SECRET, DATABASE_URL, REDIS_URL
PERSIST_DEBOUNCE_MS=2000
APPROVAL_TTL_MS=60000
HOST_RECONNECT_GRACE_MS=120000
RUN_WORKERS_INLINE=false
VITE_API_URL, VITE_WS_URL
```
 
Check current plan limits (sleeping services, worker availability, data retention) before choosing a host.
 
## 15. Repository structure
 
```
youtube-watch-party/
├── apps/
│   ├── web/src/            # pages, components, hooks, store
│   └── server/src/
│       ├── domain/         # Room, Participant, PlaybackState, PermissionPolicy
│       ├── services/
│       ├── ws/             # SocketServer, MessageHandler, RateLimiter
│       ├── routes/
│       ├── queues/         # QueueProducer
│       ├── workers/        # persistence, approval, lifecycle, audit
│       ├── db/             # clients, Lua scripts
│       ├── server.ts       # gateway entry
│       └── worker.ts       # worker entry
├── packages/shared/        # Zod schemas, event and job types
├── db/migrations/
├── docker-compose.yml
├── ARCHITECTURE.md
└── README.md
```
 
The worker shares the server package, so both use the same services without duplicated code.
 
## 16. Build plan and tests
 
| Phase | Scope |
|---|---|
| 1 (required) | Rooms, join, roster, synced player, roles, removal |
| 2 (required) | Approval flow, host transfer, deployment, README |
| 3 (bonus) | PostgreSQL persistence hardening, BullMQ workers, chat |
| 4 (bonus) | Redis adapter, multiple instances, load test |
 
In phases 1 and 2, approval expiry can use an in-process timer behind the `QueueProducer` interface.
 
**Must-pass tests**
 
- A Participant's `seek` is rejected.
- A Moderator cannot assign roles or remove anyone.
- A late joiner lands at the correct time.
- Closing one of two tabs does not mark the user offline.
- A removed user's old token is rejected.
- Two simultaneous approvals apply once.
- Rapid seeking leaves the latest position saved.
- A host who reconnects within the grace period stays host.
 