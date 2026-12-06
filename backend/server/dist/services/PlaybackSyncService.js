import { RedisKeys, extractYouTubeVideoId, } from "@watchparty/shared";
import { UPDATE_PLAYBACK_LUA } from "../db/redis.js";
import { AppError } from "../domain/errors.js";
const ROOM_TTL_SEC = 86_400;
export class PlaybackSyncService {
    redis;
    roomManager;
    acl;
    queues;
    constructor(redis, roomManager, acl, queues) {
        this.redis = redis;
        this.roomManager = roomManager;
        this.acl = acl;
        this.queues = queues;
    }
    async play(roomId, actorUserId, explicitTimeSec) {
        const room = await this.roomManager.loadRoom(roomId);
        const actor = room.requireParticipant(actorUserId);
        await this.acl.assertPlaybackControl(roomId, actor);
        const nowMs = Date.now();
        const nextTime = explicitTimeSec !== undefined ? explicitTimeSec : room.playback.computeEffectiveTime(nowMs);
        return this.commitPlaybackMutation({
            roomId,
            videoId: "__KEEP__",
            playState: "PLAYING",
            baseTimeSec: nextTime,
            playbackRate: room.playback.playbackRate,
            serverTimestampMs: nowMs,
            updatedBy: actorUserId,
        });
    }
    async pause(roomId, actorUserId, timeSec) {
        const room = await this.roomManager.loadRoom(roomId);
        const actor = room.requireParticipant(actorUserId);
        await this.acl.assertPlaybackControl(roomId, actor);
        return this.commitPlaybackMutation({
            roomId,
            videoId: "__KEEP__",
            playState: "PAUSED",
            baseTimeSec: Math.max(0, timeSec),
            playbackRate: room.playback.playbackRate,
            serverTimestampMs: Date.now(),
            updatedBy: actorUserId,
        });
    }
    async seek(roomId, actorUserId, timeSec) {
        const room = await this.roomManager.loadRoom(roomId);
        const actor = room.requireParticipant(actorUserId);
        await this.acl.assertPlaybackControl(roomId, actor);
        return this.commitPlaybackMutation({
            roomId,
            videoId: "__KEEP__",
            playState: room.playback.playState,
            baseTimeSec: Math.max(0, timeSec),
            playbackRate: room.playback.playbackRate,
            serverTimestampMs: Date.now(),
            updatedBy: actorUserId,
        });
    }
    async changeVideo(roomId, actorUserId, rawVideoInput) {
        const room = await this.roomManager.loadRoom(roomId);
        const actor = room.requireParticipant(actorUserId);
        await this.acl.assertPlaybackControl(roomId, actor);
        const videoId = extractYouTubeVideoId(rawVideoInput);
        if (!videoId) {
            throw new AppError("VALIDATION_ERROR", "Invalid YouTube video URL or video ID");
        }
        const dto = await this.commitPlaybackMutation({
            roomId,
            videoId,
            playState: "PLAYING",
            baseTimeSec: 0,
            playbackRate: 1.0,
            serverTimestampMs: Date.now(),
            updatedBy: actorUserId,
        });
        await this.queues.enqueueAuditEvent({
            roomId,
            actorUserId,
            targetUserId: null,
            action: "VIDEO_CHANGED",
            metadata: { videoId, version: dto.version },
        });
        return dto;
    }
    async commitPlaybackMutation(params) {
        const result = (await this.redis.eval(UPDATE_PLAYBACK_LUA, 1, RedisKeys.roomState(params.roomId), params.videoId, params.playState, String(params.baseTimeSec), String(params.playbackRate), String(params.serverTimestampMs), params.updatedBy, String(ROOM_TTL_SEC)));
        const version = Number(result[0]);
        const resolvedVideoId = String(result[1] ?? "");
        await this.queues.enqueuePlaybackFlush(params.roomId, version);
        return {
            videoId: resolvedVideoId,
            playState: params.playState,
            baseTimeSec: params.baseTimeSec,
            playbackRate: params.playbackRate,
            serverTimestampMs: params.serverTimestampMs,
            version,
            updatedBy: params.updatedBy,
        };
    }
}
//# sourceMappingURL=PlaybackSyncService.js.map