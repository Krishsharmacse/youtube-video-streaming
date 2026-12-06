import assert from "node:assert/strict";
import test from "node:test";
import { RedisKeys } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { Pool } from "pg";
import { processApprovalExpiry } from "../ApprovalTimeoutWorker.js";
import { processRoomLifecycleJob } from "../RoomLifecycleWorker.js";
import { processPersistenceJob } from "../StatePersistenceWorker.js";

test("processApprovalExpiry publishes request_expired only when DB transitions PENDING -> EXPIRED", async () => {
  const deletedKeys: Array<[string, string]> = [];
  const published: Array<[string, string]> = [];

  const mockRedis = {
    async hdel(key: string, field: string) {
      deletedKeys.push([key, field]);
      return 1;
    },
    async publish(channel: string, msg: string) {
      published.push([channel, msg]);
      return 1;
    },
  } as unknown as Redis;

  const mockPgPending = {
    async query() {
      return { rows: [{ id: "req-1" }] };
    },
  } as unknown as Pool;

  const expired = await processApprovalExpiry(
    {
      type: "EXPIRE_CHANGE_REQUEST",
      requestId: "req-1",
      roomId: "room-1",
      requesterId: "user-1",
      expiresAtMs: Date.now() - 1000,
    },
    mockRedis,
    mockPgPending,
  );

  assert.equal(expired, true);
  assert.deepEqual(deletedKeys, [[RedisKeys.roomRequests("room-1"), "req-1"]]);
  assert.equal(published.length, 1);
  assert.equal(published[0]?.[0], RedisKeys.workerNotifyChannel);

  const mockPgAlreadyReviewed = {
    async query() {
      return { rows: [] };
    },
  } as unknown as Pool;

  const skipped = await processApprovalExpiry(
    {
      type: "EXPIRE_CHANGE_REQUEST",
      requestId: "req-2",
      roomId: "room-1",
      requesterId: "user-1",
      expiresAtMs: Date.now() - 1000,
    },
    mockRedis,
    mockPgAlreadyReviewed,
  );
  assert.equal(skipped, false);
  assert.equal(published.length, 1);
});

test("processPersistenceJob flushes latest Redis state with version guard", async () => {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const mockRedis = {
    async hgetall() {
      return {
        videoId: "dQw4w9WgXcQ",
        playState: "PLAYING",
        baseTimeSec: "95.5",
        playbackRate: "1",
        serverTimestampMs: "1700000000000",
        version: "12",
        updatedBy: "u-host",
      };
    },
  } as unknown as Redis;

  const mockPg = {
    async query(sql: string, params: unknown[]) {
      queries.push({ sql, params });
      return { rows: [] };
    },
  } as unknown as Pool;

  await processPersistenceJob(
    {
      type: "FLUSH_PLAYBACK_STATE",
      roomId: "room-1",
      expectedVersion: 10,
      triggeredAtMs: 1700000000000,
    },
    mockRedis,
    mockPg,
  );

  assert.equal(queries.length, 1);
  assert.match(queries[0]!.sql, /WHERE playback_state\.version < EXCLUDED\.version/);
  assert.equal(queries[0]!.params[5], 12);
});

test("processRoomLifecycleJob promotes Moderator when Host stays offline past grace period", async () => {
  const published: string[] = [];
  const hsetCalls: Array<[string, string, string]> = [];

  const mockRedis = {
    async hgetall() {
      return {
        "u-host": JSON.stringify({
          userId: "u-host",
          username: "HostUser",
          role: "HOST",
          socketId: "s1",
          joinedAtMs: 100,
          online: false,
        }),
        "u-part": JSON.stringify({
          userId: "u-part",
          username: "PartUser",
          role: "PARTICIPANT",
          socketId: "s2",
          joinedAtMs: 150,
          online: true,
        }),
        "u-mod": JSON.stringify({
          userId: "u-mod",
          username: "ModUser",
          role: "MODERATOR",
          socketId: "s3",
          joinedAtMs: 200,
          online: true,
        }),
      };
    },
    async hset(key: string, field: string, value: string) {
      hsetCalls.push([key, field, value]);
      return 1;
    },
    async publish(_channel: string, raw: string) {
      published.push(raw);
      return 1;
    },
  } as unknown as Redis;

  const mockPg = {
    async query() {
      return { rows: [] };
    },
  } as unknown as Pool;

  await processRoomLifecycleJob(
    {
      type: "HOST_DISCONNECT_GRACE",
      roomId: "room-1",
      disconnectedHostId: "u-host",
      graceDeadlineMs: Date.now() - 100,
    },
    mockRedis,
    mockPg,
  );

  assert.equal(published.length, 1);
  const msg = JSON.parse(published[0]!) as { newHostId: string; event: string };
  assert.equal(msg.event, "host_auto_transferred");
  assert.equal(msg.newHostId, "u-mod");
  assert.ok(hsetCalls.some(([, field, val]) => field === "hostUserId" && val === "u-mod"));
});
