# Concurrency Control & Consistency Architecture

This document explains how the **YouTube Watch Party** system prevents race conditions, split-brain playback state, duplicate approval actions, and database write storms under concurrent load.

---

## 1. Atomic Playback State (`UPDATE_PLAYBACK_LUA` in Redis)
**Problem**: If a Host and a Moderator (or two Moderators) click `play`, `pause`, or `seek` at the same millisecond across different WebSocket gateway instances, a naive read-modify-write (`HGETALL` -> `HSET`) would overwrite one update with stale data.

**Solution** ([backend/server/src/db/redis.ts](backend/server/src/db/redis.ts)):
- Every playback mutation executes inside a single **atomic Redis Lua script** (`UPDATE_PLAYBACK_LUA`).
- Redis executes Lua scripts single-threadedly, guaranteeing that:
  1. `version` is incremented monotonically (`HINCRBY room:{roomId}:state version 1`).
  2. `videoId`, `playState`, `baseTimeSec`, `playbackRate`, `serverTimestampMs`, and `updatedBy` are written together atomically.

---

## 2. Client-Side Stale Packet Ordering
**Problem**: Network jitter or cross-node Pub/Sub delivery can cause an older `sync_state` event (`version: 14`) to arrive after a newer one (`version: 15`).

**Solution** ([frontend/src/hooks/useWatchPartySocket.ts](frontend/src/hooks/useWatchPartySocket.ts)):
- The client compares incoming `state.version` against `prev.version`:
  ```ts
  setPlayback((prev) => (!prev || state.version >= prev.version ? state : prev));
  ```
- Stale out-of-order packets are discarded.

---

## 3. Database Optimistic Version Guard & Write-Behind Debouncing
**Problem**: Rapid timeline scrubbing (`seek` spam) could flood PostgreSQL with concurrent `UPDATE` queries, and delayed worker jobs could arrive out of order.

**Solution**:
- **Debounced Job Deduplication** ([backend/server/src/queues/QueueProducer.ts](backend/server/src/queues/QueueProducer.ts)): `enqueuePlaybackFlush(roomId, version)` uses a deterministic `jobId: "flush-{roomId}"` with a 2,000 ms delay, collapsing bursts of seeks into a single PostgreSQL write.
- **Optimistic Version Guard** ([backend/worker/src/workers/StatePersistenceWorker.ts](backend/worker/src/workers/StatePersistenceWorker.ts)):
  ```sql
  ON CONFLICT (room_id) DO UPDATE SET ...
  WHERE playback_state.version < EXCLUDED.version
  ```
  If an older job runs after a newer one, PostgreSQL rejects the stale overwrite.

---

## 4. Atomic Approval Request Transitions
**Problem**: A Host/Moderator could click **Approve** at the exact moment `ApprovalTimeoutWorker` fires to expire the request, or two Moderators could click **Approve** and **Reject** simultaneously.

**Solution** ([backend/server/src/services/ApprovalService.ts](backend/server/src/services/ApprovalService.ts) & [backend/worker/src/workers/ApprovalTimeoutWorker.ts](backend/worker/src/workers/ApprovalTimeoutWorker.ts)):
- Both use an atomic conditional `UPDATE`:
  ```sql
  UPDATE playback_requests
  SET status = $1, ...
  WHERE id = $3 AND room_id = $4 AND status = 'PENDING'
  RETURNING ...
  ```
- Only the **first** writer transitions the row from `PENDING` and receives `RETURNING` rows; the second writer receives 0 rows and aborts cleanly without double-executing playback or sending duplicate notifications.

---

## 5. Atomic Rate Limiting (Redis Lua Token Bucket)
**Problem**: Checking a counter and incrementing it in two separate Redis commands (`GET` + `INCR`) allows concurrent bursts to slip past the limit.

**Solution** ([backend/server/src/ws/RateLimiter.ts](backend/server/src/ws/RateLimiter.ts)):
- `TOKEN_BUCKET_LUA` atomically computes elapsed refill time, caps tokens at `capacity`, decrements 1 token if `tokens >= 1`, and returns `{ allowed, remainingTokens, retryAfterMs }` in a single Redis round-trip.
- Applied to both WebSocket events (`15 / 5s` per `ip:deviceId`) and HTTP auth/room endpoints (`5–10 / 60s`).

---

## 6. Horizontal Scaling & Cross-Instance Sync
- **Stateless WS Gateways**: `@socket.io/redis-adapter` + Redis Pub/Sub broadcasts room events across all `server-*` instances.
- **Sticky Sessions**: [nginx.conf](nginx.conf) uses `ip_hash` for Socket.IO HTTP long-polling fallback.
- **Connection Pooling**: `pg.Pool` (`max: 20` on server, `max: 15` on worker) bounds concurrent database connections.
