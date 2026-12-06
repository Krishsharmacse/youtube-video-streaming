import {
  type PlayStatus,
  type PlaybackStateDTO,
  RedisKeys,
  extractYouTubeVideoId,
} from "@watchparty/shared";
import type { Redis } from "ioredis";
import { UPDATE_PLAYBACK_LUA } from "../db/redis.js";
import { AppError } from "../domain/errors.js";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";

const ROOM_TTL_SEC = 86_400;

export class PlaybackSyncService {
  constructor(
    private readonly redis: Redis,
    private readonly roomManager: RoomManager,
    private readonly acl: AccessControlService,
    private readonly queues: IQueueProducer,
  ) {}

  public async play(
    roomId: string,
    actorUserId: string,
    explicitTimeSec?: number,
  ): Promise<PlaybackStateDTO> {
    const room = await this.roomManager.loadRoom(roomId);
    const actor = room.requireParticipant(actorUserId);
    await this.acl.assertPlaybackControl(roomId, actor);

    const nowMs = Date.now();
    const nextTime =
      explicitTimeSec !== undefined ? explicitTimeSec : room.playback.computeEffectiveTime(nowMs);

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

  public async pause(
    roomId: string,
    actorUserId: string,
    timeSec: number,
  ): Promise<PlaybackStateDTO> {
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

  public async seek(
    roomId: string,
    actorUserId: string,
    timeSec: number,
  ): Promise<PlaybackStateDTO> {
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

  public async setSpeed(
    roomId: string,
    actorUserId: string,
    rate: number,
  ): Promise<PlaybackStateDTO> {
    const room = await this.roomManager.loadRoom(roomId);
    const actor = room.requireParticipant(actorUserId);
    await this.acl.assertPlaybackControl(roomId, actor);

    const nowMs = Date.now();
    const currentEffectiveTime = room.playback.computeEffectiveTime(nowMs);

    return this.commitPlaybackMutation({
      roomId,
      videoId: "__KEEP__",
      playState: room.playback.playState,
      baseTimeSec: currentEffectiveTime,
      playbackRate: rate,
      serverTimestampMs: nowMs,
      updatedBy: actorUserId,
    });
  }

  public async changeVideo(
    roomId: string,
    actorUserId: string,
    rawVideoInput: string,
  ): Promise<PlaybackStateDTO> {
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

  private async commitPlaybackMutation(params: {
    roomId: string;
    videoId: string;
    playState: PlayStatus;
    baseTimeSec: number;
    playbackRate: number;
    serverTimestampMs: number;
    updatedBy: string;
  }): Promise<PlaybackStateDTO> {
    const result = (await this.redis.eval(
      UPDATE_PLAYBACK_LUA,
      1,
      RedisKeys.roomState(params.roomId),
      params.videoId,
      params.playState,
      String(params.baseTimeSec),
      String(params.playbackRate),
      String(params.serverTimestampMs),
      params.updatedBy,
      String(ROOM_TTL_SEC),
    )) as [number, string];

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
