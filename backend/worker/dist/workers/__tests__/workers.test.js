import assert from "node:assert/strict";
import test from "node:test";
import { RedisKeys } from "@watchparty/shared";
import { processApprovalExpiry } from "../ApprovalTimeoutWorker.js";
import { processRoomLifecycleJob } from "../RoomLifecycleWorker.js";
import { processPersistenceJob } from "../StatePersistenceWorker.js";
test("processApprovalExpiry publishes request_expired only when DB transitions PENDING -> EXPIRED", async () => {
    const deletedKeys = [];
    const published = [];
    const mockRedis = {
        async hdel(key, field) {
            deletedKeys.push([key, field]);
            return 1;
        },
        async publish(channel, msg) {
            published.push([channel, msg]);
            return 1;
        },
    };
    const mockPgPending = {
        async query() {
            return { rows: [{ id: "req-1" }] };
        },
    };
    const expired = await processApprovalExpiry({
        type: "EXPIRE_CHANGE_REQUEST",
        requestId: "req-1",
        roomId: "room-1",
        requesterId: "user-1",
        expiresAtMs: Date.now() - 1000,
    }, mockRedis, mockPgPending);
    assert.equal(expired, true);
    assert.deepEqual(deletedKeys, [[RedisKeys.roomRequests("room-1"), "req-1"]]);
    assert.equal(published.length, 1);
    assert.equal(published[0]?.[0], RedisKeys.workerNotifyChannel);
    const mockPgAlreadyReviewed = {
        async query() {
            return { rows: [] };
        },
    };
    const skipped = await processApprovalExpiry({
        type: "EXPIRE_CHANGE_REQUEST",
        requestId: "req-2",
        roomId: "room-1",
        requesterId: "user-1",
        expiresAtMs: Date.now() - 1000,
    }, mockRedis, mockPgAlreadyReviewed);
    assert.equal(skipped, false);
    assert.equal(published.length, 1);
});
test("processPersistenceJob flushes latest Redis state with version guard", async () => {
    const queries = [];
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
    };
    const mockPg = {
        async query(sql, params) {
            queries.push({ sql, params });
            return { rows: [] };
        },
    };
    await processPersistenceJob({
        type: "FLUSH_PLAYBACK_STATE",
        roomId: "room-1",
        expectedVersion: 10,
        triggeredAtMs: 1700000000000,
    }, mockRedis, mockPg);
    assert.equal(queries.length, 1);
    assert.match(queries[0].sql, /WHERE playback_state\.version < EXCLUDED\.version/);
    assert.equal(queries[0].params[5], 12);
});
test("processRoomLifecycleJob promotes Moderator when Host stays offline past grace period", async () => {
    const published = [];
    const hsetCalls = [];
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
        async hset(key, field, value) {
            hsetCalls.push([key, field, value]);
            return 1;
        },
        async publish(_channel, raw) {
            published.push(raw);
            return 1;
        },
    };
    const mockPg = {
        async query() {
            return { rows: [] };
        },
    };
    await processRoomLifecycleJob({
        type: "HOST_DISCONNECT_GRACE",
        roomId: "room-1",
        disconnectedHostId: "u-host",
        graceDeadlineMs: Date.now() - 100,
    }, mockRedis, mockPg);
    assert.equal(published.length, 1);
    const msg = JSON.parse(published[0]);
    assert.equal(msg.event, "host_auto_transferred");
    assert.equal(msg.newHostId, "u-mod");
    assert.ok(hsetCalls.some(([, field, val]) => field === "hostUserId" && val === "u-mod"));
});
//# sourceMappingURL=workers.test.js.map