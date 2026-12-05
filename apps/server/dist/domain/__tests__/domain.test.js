import assert from "node:assert/strict";
import test from "node:test";
import { extractYouTubeVideoId } from "@watchparty/shared";
import { AppError } from "../errors.js";
import { Participant } from "../Participant.js";
import { PlaybackState } from "../PlaybackState.js";
import { Room } from "../Room.js";
import { AccessControlService } from "../../services/AccessControlService.js";
function createFakeQueueProducer() {
    const auditActions = [];
    return {
        auditActions,
        async enqueuePlaybackFlush() { },
        async enqueueParticipantSync() { },
        async enqueueChatBatch() { },
        async enqueueApprovalExpiry() { },
        async enqueueHostDisconnectGrace() { },
        async enqueueIdleRoomCheck() { },
        async enqueueAuditEvent(input) {
            auditActions.push(input.action);
        },
        async close() { },
    };
}
test("PlaybackState.computeEffectiveTime advances only while PLAYING", () => {
    const t0 = 1_700_000_000_000;
    const playing = new PlaybackState({
        videoId: "dQw4w9WgXcQ",
        playState: "PLAYING",
        baseTimeSec: 30,
        playbackRate: 1.5,
        serverTimestampMs: t0,
        version: 2,
    });
    assert.equal(playing.computeEffectiveTime(t0 + 4_000), 36);
    const paused = new PlaybackState({
        videoId: "dQw4w9WgXcQ",
        playState: "PAUSED",
        baseTimeSec: 42.5,
        serverTimestampMs: t0,
    });
    assert.equal(paused.computeEffectiveTime(t0 + 10_000), 42.5);
});
test("Room RBAC: Host assigns Moderator, transfers host, and selects auto-host candidate", () => {
    const host = new Participant({
        userId: "u-host",
        username: "Alice",
        role: "HOST",
        socketId: "s-1",
        joinedAtMs: 100,
        online: true,
    });
    const p1 = new Participant({
        userId: "u-1",
        username: "Bob",
        role: "PARTICIPANT",
        socketId: "s-2",
        joinedAtMs: 200,
        online: true,
    });
    const p2 = new Participant({
        userId: "u-2",
        username: "Charlie",
        role: "PARTICIPANT",
        socketId: "s-3",
        joinedAtMs: 300,
        online: true,
    });
    const room = new Room({
        id: "r-1",
        roomCode: "ABC123",
        title: "Movie Night",
        hostUserId: "u-host",
        allowRequests: true,
        isActive: true,
        maxCapacity: 50,
    }, undefined, [host, p1, p2]);
    // Non-host cannot assign role
    assert.throws(() => room.assignRole("u-1", "u-2", "MODERATOR"), (err) => err instanceof AppError && err.code === "FORBIDDEN");
    // Host promotes Charlie to Moderator
    room.assignRole("u-host", "u-2", "MODERATOR");
    assert.equal(p2.role, "MODERATOR");
    assert.equal(p2.canControlPlayback(), true);
    assert.equal(p1.canControlPlayback(), false);
    // Auto-host candidate prefers Moderator (Charlie) even though Bob joined earlier
    assert.equal(room.selectAutoHostCandidate()?.userId, "u-2");
    // Host transfers ownership to Charlie
    const { previousHost, newHost } = room.transferHost("u-host", "u-2");
    assert.equal(previousHost.role, "MODERATOR");
    assert.equal(newHost.role, "HOST");
    assert.equal(room.hostUserId, "u-2");
});
test("AccessControlService blocks Participant playback and logs PERMISSION_DENIED audit", async () => {
    const fakeQueues = createFakeQueueProducer();
    const acl = new AccessControlService(fakeQueues);
    const participant = new Participant({
        userId: "u-part",
        username: "Dave",
        role: "PARTICIPANT",
        socketId: "s-4",
        joinedAtMs: 400,
        online: true,
    });
    const moderator = new Participant({
        userId: "u-mod",
        username: "Eve",
        role: "MODERATOR",
        socketId: "s-5",
        joinedAtMs: 500,
        online: true,
    });
    await acl.assertPlaybackControl("r-1", moderator);
    await assert.rejects(() => acl.assertPlaybackControl("r-1", participant), (err) => err instanceof AppError && err.code === "FORBIDDEN");
    assert.deepEqual(fakeQueues.auditActions, ["PERMISSION_DENIED"]);
});
test("extractYouTubeVideoId parses watch, short, embed, and raw IDs", () => {
    assert.equal(extractYouTubeVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s"), "dQw4w9WgXcQ");
    assert.equal(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
    assert.equal(extractYouTubeVideoId("https://example.com/not-youtube"), null);
});
//# sourceMappingURL=domain.test.js.map