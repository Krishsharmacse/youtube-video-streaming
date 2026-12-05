import { randomUUID } from "node:crypto";
import {
  type ChangeRequestDTO,
  type PlaybackStateDTO,
  RedisKeys,
  type RequestActionType,
  type RequestDecision,
  extractYouTubeVideoId,
} from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import { AppError } from "../domain/errors.js";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";
import type { PlaybackSyncService } from "./PlaybackSyncService.js";

const MAX_PENDING_PER_USER = 3;

export class ApprovalService {
  constructor(
    private readonly pg: PostgresClient,
    private readonly redis: Redis,
    private readonly roomManager: RoomManager,
    private readonly acl: AccessControlService,
    private readonly playbackSync: PlaybackSyncService,
    private readonly queues: IQueueProducer,
    private readonly approvalTtlMs: number,
  ) {}

  public async requestChange(input: {
    roomId: string;
    requesterId: string;
    actionType: RequestActionType;
    payload: { time?: number; videoId?: string };
  }): Promise<ChangeRequestDTO> {
    const room = await this.roomManager.loadRoom(input.roomId);
    const requester = room.requireParticipant(input.requesterId);

    if (!room.allowRequests) {
      throw new AppError("FORBIDDEN", "Change requests are disabled in this room");
    }

    if (requester.canControlPlayback()) {
      throw new AppError(
        "CONFLICT",
        "Host and Moderators can control playback directly without requesting approval",
      );
    }

    const normalizedPayload = this.validateRequestPayload(input.actionType, input.payload);

    // Enforce max pending requests per requester
    const existingRaw = await this.redis.hvals(RedisKeys.roomRequests(input.roomId));
    const nowMs = Date.now();
    const userPendingCount = existingRaw
      .map((s) => JSON.parse(s) as ChangeRequestDTO)
      .filter(
        (r) =>
          r.requesterId === input.requesterId &&
          r.status === "PENDING" &&
          r.expiresAtMs > nowMs,
      ).length;

    if (userPendingCount >= MAX_PENDING_PER_USER) {
      throw new AppError(
        "RATE_LIMITED",
        `Maximum of ${MAX_PENDING_PER_USER} pending requests reached; wait for review or expiry`,
      );
    }

    const requestId = randomUUID();
    const expiresAtMs = nowMs + this.approvalTtlMs;
    const dto: ChangeRequestDTO = {
      requestId,
      roomId: input.roomId,
      requesterId: requester.userId,
      username: requester.username,
      actionType: input.actionType,
      payload: normalizedPayload,
      status: "PENDING",
      createdAtMs: nowMs,
      expiresAtMs,
    };

    await this.pg.query(
      `INSERT INTO playback_requests (id, room_id, requester_user_id, action_type, payload, status, expires_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, 'PENDING', TO_TIMESTAMP($6 / 1000.0))`,
      [
        requestId,
        input.roomId,
        requester.userId,
        input.actionType,
        JSON.stringify(normalizedPayload),
        expiresAtMs,
      ],
    );

    await this.redis
      .pipeline()
      .hset(RedisKeys.roomRequests(input.roomId), requestId, JSON.stringify(dto))
      .expire(RedisKeys.roomRequests(input.roomId), 86_400)
      .exec();

    await this.queues.enqueueApprovalExpiry(
      {
        type: "EXPIRE_CHANGE_REQUEST",
        requestId,
        roomId: input.roomId,
        requesterId: requester.userId,
        expiresAtMs,
      },
      this.approvalTtlMs,
    );

    return dto;
  }

  public async reviewRequest(input: {
    roomId: string;
    reviewerId: string;
    requestId: string;
    decision: RequestDecision;
  }): Promise<{
    request: ChangeRequestDTO;
    playback?: PlaybackStateDTO;
  }> {
    const room = await this.roomManager.loadRoom(input.roomId);
    const reviewer = room.requireParticipant(input.reviewerId);
    await this.acl.assertReviewRequests(input.roomId, reviewer);

    const res = await this.pg.query<{
      id: string;
      requester_user_id: string;
      action_type: RequestActionType;
      payload: { time?: number; videoId?: string };
      created_at: Date;
      expires_at: Date;
    }>(
      `UPDATE playback_requests
       SET status = $1, reviewed_by_user_id = $2, reviewed_at = NOW()
       WHERE id = $3 AND room_id = $4 AND status = 'PENDING' AND expires_at > NOW()
       RETURNING id, requester_user_id, action_type, payload, created_at, expires_at`,
      [input.decision, reviewer.userId, input.requestId, input.roomId],
    );

    const row = res.rows[0];
    if (!row) {
      await this.redis.hdel(RedisKeys.roomRequests(input.roomId), input.requestId);
      throw new AppError("NOT_FOUND", "Pending request not found or already resolved/expired");
    }

    await this.redis.hdel(RedisKeys.roomRequests(input.roomId), input.requestId);

    const requester = room.getParticipant(row.requester_user_id);
    const updatedDto: ChangeRequestDTO = {
      requestId: row.id,
      roomId: input.roomId,
      requesterId: row.requester_user_id,
      username: requester?.username ?? "Participant",
      actionType: row.action_type,
      payload: row.payload,
      status: input.decision,
      createdAtMs: new Date(row.created_at).getTime(),
      expiresAtMs: new Date(row.expires_at).getTime(),
    };

    let playback: PlaybackStateDTO | undefined;
    if (input.decision === "APPROVED") {
      playback = await this.executeApprovedAction(
        input.roomId,
        reviewer.userId,
        row.action_type,
        row.payload,
      );
    }

    await this.queues.enqueueAuditEvent({
      roomId: input.roomId,
      actorUserId: reviewer.userId,
      targetUserId: row.requester_user_id,
      action: input.decision === "APPROVED" ? "REQUEST_APPROVED" : "REQUEST_REJECTED",
      metadata: {
        requestId: row.id,
        actionType: row.action_type,
        payload: row.payload,
      },
    });

    return { request: updatedDto, playback };
  }

  private async executeApprovedAction(
    roomId: string,
    reviewerId: string,
    actionType: RequestActionType,
    payload: { time?: number; videoId?: string },
  ): Promise<PlaybackStateDTO> {
    switch (actionType) {
      case "PLAY":
        return this.playbackSync.play(roomId, reviewerId, payload.time);
      case "PAUSE":
        return this.playbackSync.pause(roomId, reviewerId, payload.time ?? 0);
      case "SEEK":
        return this.playbackSync.seek(roomId, reviewerId, payload.time ?? 0);
      case "CHANGE_VIDEO":
        return this.playbackSync.changeVideo(roomId, reviewerId, payload.videoId ?? "");
    }
  }

  private validateRequestPayload(
    actionType: RequestActionType,
    payload: { time?: number; videoId?: string },
  ): { time?: number; videoId?: string } {
    if (actionType === "CHANGE_VIDEO") {
      const videoId = payload.videoId ? extractYouTubeVideoId(payload.videoId) : null;
      if (!videoId) {
        throw new AppError("VALIDATION_ERROR", "CHANGE_VIDEO request requires a valid YouTube videoId or URL");
      }
      return { videoId };
    }
    if (actionType === "SEEK" || actionType === "PAUSE") {
      if (typeof payload.time !== "number" || !Number.isFinite(payload.time) || payload.time < 0) {
        throw new AppError("VALIDATION_ERROR", `${actionType} request requires a non-negative time in seconds`);
      }
      return { time: payload.time };
    }
    return payload.time !== undefined ? { time: payload.time } : {};
  }
}
