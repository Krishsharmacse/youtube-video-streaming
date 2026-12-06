import {
  type AckResponse,
  AssignRolePayloadSchema,
  ChangeVideoPayloadSchema,
  ChatMessagePayloadSchema,
  JoinRoomPayloadSchema,
  LeaveRoomPayloadSchema,
  PausePayloadSchema,
  PingSyncPayloadSchema,
  PlayPayloadSchema,
  ReactionPayloadSchema,
  RedisKeys,
  RemoveParticipantPayloadSchema,
  RequestChangePayloadSchema,
  ReviewRequestPayloadSchema,
  SeekPayloadSchema,
  SetSpeedPayloadSchema,
  TransferHostPayloadSchema,
  WS_EVENTS,
} from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { Server, Socket } from "socket.io";
import { ZodError } from "zod";
import { AppError } from "../domain/errors.js";
import type { ApprovalService } from "../services/ApprovalService.js";
import type { ChatService } from "../services/ChatService.js";
import type { PlaybackSyncService } from "../services/PlaybackSyncService.js";
import type { RoomService } from "../services/RoomService.js";
import type { RateLimiter } from "./RateLimiter.js";

export interface AuthenticatedSocketData {
  userId: string;
  username: string;
  currentRoomId?: string;
}

export type WatchPartySocket = Socket<
  Record<string, (...args: any[]) => void>,
  Record<string, (...args: any[]) => void>,
  Record<string, never>,
  AuthenticatedSocketData
>;

type AckFn<T = unknown> = ((res: AckResponse<T>) => void) | undefined;

export class MessageHandler {
  constructor(
    private readonly io: Server,
    private readonly redis: Redis,
    private readonly roomService: RoomService,
    private readonly playbackSync: PlaybackSyncService,
    private readonly approvalService: ApprovalService,
    private readonly chatService: ChatService,
    private readonly rateLimiter: RateLimiter,
  ) {}

  public registerSocket(socket: WatchPartySocket): void {
    socket.on(WS_EVENTS.JOIN_ROOM, (raw, ack) =>
      this.guard(socket, ack, false, () => this.handleJoinRoom(socket, raw)),
    );
    socket.on(WS_EVENTS.LEAVE_ROOM, (raw, ack) =>
      this.guard(socket, ack, false, () => this.handleLeaveRoom(socket, raw)),
    );
    socket.on(WS_EVENTS.PLAY, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handlePlay(socket, raw)),
    );
    socket.on(WS_EVENTS.PAUSE, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handlePause(socket, raw)),
    );
    socket.on(WS_EVENTS.SEEK, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleSeek(socket, raw)),
    );
    socket.on(WS_EVENTS.SET_SPEED, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleSetSpeed(socket, raw)),
    );
    socket.on(WS_EVENTS.CHANGE_VIDEO, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleChangeVideo(socket, raw)),
    );
    socket.on(WS_EVENTS.ASSIGN_ROLE, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleAssignRole(socket, raw)),
    );
    socket.on(WS_EVENTS.REMOVE_PARTICIPANT, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleRemoveParticipant(socket, raw)),
    );
    socket.on(WS_EVENTS.TRANSFER_HOST, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleTransferHost(socket, raw)),
    );
    socket.on(WS_EVENTS.REQUEST_CHANGE, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleRequestChange(socket, raw)),
    );
    socket.on(WS_EVENTS.REVIEW_REQUEST, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleReviewRequest(socket, raw)),
    );
    socket.on(WS_EVENTS.CHAT_MESSAGE, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleChatMessage(socket, raw)),
    );
    socket.on(WS_EVENTS.REACTION, (raw, ack) =>
      this.guard(socket, ack, true, () => this.handleReaction(socket, raw)),
    );
    socket.on(WS_EVENTS.PING_SYNC, (raw, ack) =>
      this.guard(socket, ack, false, () => this.handlePingSync(socket, raw)),
    );
    socket.on("disconnect", () => {
      void this.handleDisconnect(socket);
    });
  }

  private async handleJoinRoom(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(JoinRoomPayloadSchema, raw);

    if (socket.data.currentRoomId) {
      await this.leaveCurrentRoom(socket, false);
    }

    const { snapshot, joinedParticipant } = await this.roomService.joinRoom({
      roomCode: payload.roomCode,
      userId: socket.data.userId,
      username: payload.username || socket.data.username,
      socketId: socket.id,
    });

    socket.data.currentRoomId = snapshot.roomId;
    socket.data.username = joinedParticipant.username;
    await socket.join(snapshot.roomId);
    await this.redis.hset(RedisKeys.socketSession(socket.id), {
      userId: socket.data.userId,
      roomId: snapshot.roomId,
      role: joinedParticipant.role,
    });
    await this.redis.expire(RedisKeys.socketSession(socket.id), 86_400);

    socket.emit(WS_EVENTS.SYNC_STATE, snapshot.playback);
    socket.to(snapshot.roomId).emit(WS_EVENTS.USER_JOINED, {
      userId: joinedParticipant.userId,
      username: joinedParticipant.username,
      role: joinedParticipant.role,
      participants: snapshot.participants,
    });

    return snapshot;
  }

  private async handleLeaveRoom(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(LeaveRoomPayloadSchema, raw);
    if (socket.data.currentRoomId !== payload.roomId) {
      return { left: false };
    }
    await this.leaveCurrentRoom(socket, false);
    return { left: true };
  }

  private async handlePlay(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(PlayPayloadSchema, raw);
    const state = await this.playbackSync.play(payload.roomId, socket.data.userId, payload.time);
    this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, state);
    return state;
  }

  private async handlePause(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(PausePayloadSchema, raw);
    const state = await this.playbackSync.pause(payload.roomId, socket.data.userId, payload.time);
    this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, state);
    return state;
  }

  private async handleSeek(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(SeekPayloadSchema, raw);
    const state = await this.playbackSync.seek(payload.roomId, socket.data.userId, payload.time);
    this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, state);
    return state;
  }

  private async handleSetSpeed(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(SetSpeedPayloadSchema, raw);
    const state = await this.playbackSync.setSpeed(payload.roomId, socket.data.userId, payload.rate);
    this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, state);
    return state;
  }

  private async handleChangeVideo(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(ChangeVideoPayloadSchema, raw);
    const state = await this.playbackSync.changeVideo(
      payload.roomId,
      socket.data.userId,
      payload.videoId,
    );
    this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, state);
    return state;
  }

  private async handleAssignRole(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(AssignRolePayloadSchema, raw);
    const result = await this.roomService.assignRole({
      roomId: payload.roomId,
      actorUserId: socket.data.userId,
      targetUserId: payload.userId,
      role: payload.role,
    });
    this.io.to(payload.roomId).emit(WS_EVENTS.ROLE_ASSIGNED, {
      userId: result.updated.userId,
      username: result.updated.username,
      role: result.updated.role,
      participants: result.participants,
    });
    return result;
  }

  private async handleRemoveParticipant(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(RemoveParticipantPayloadSchema, raw);
    const result = await this.roomService.removeParticipant({
      roomId: payload.roomId,
      actorUserId: socket.data.userId,
      targetUserId: payload.userId,
    });

    if (result.removedSocketId) {
      this.io.to(result.removedSocketId).emit(WS_EVENTS.KICKED, {
        roomId: payload.roomId,
        reason: "Removed by Host",
      });
      this.io.in(result.removedSocketId).socketsLeave(payload.roomId);
    }

    this.io.to(payload.roomId).emit(WS_EVENTS.PARTICIPANT_REMOVED, {
      userId: result.removedUserId,
      participants: result.participants,
    });

    return result;
  }

  private async handleTransferHost(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(TransferHostPayloadSchema, raw);
    const result = await this.roomService.transferHost({
      roomId: payload.roomId,
      actorUserId: socket.data.userId,
      targetUserId: payload.targetUserId,
    });

    this.io.to(payload.roomId).emit(WS_EVENTS.HOST_TRANSFERRED, result);
    return result;
  }

  private async handleRequestChange(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(RequestChangePayloadSchema, raw);
    const request = await this.approvalService.requestChange({
      roomId: payload.roomId,
      requesterId: socket.data.userId,
      actionType: payload.actionType,
      payload: payload.payload,
    });

    this.io.to(payload.roomId).emit(WS_EVENTS.CHANGE_REQUESTED, request);
    return request;
  }

  private async handleReviewRequest(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(ReviewRequestPayloadSchema, raw);
    const result = await this.approvalService.reviewRequest({
      roomId: payload.roomId,
      reviewerId: socket.data.userId,
      requestId: payload.requestId,
      decision: payload.decision,
    });

    if (result.playback) {
      this.io.to(payload.roomId).emit(WS_EVENTS.SYNC_STATE, result.playback);
    }

    this.io.to(payload.roomId).emit(WS_EVENTS.REQUEST_REVIEWED, {
      requestId: result.request.requestId,
      status: result.request.status,
      reviewedBy: socket.data.username,
    });

    return result;
  }

  private async handleChatMessage(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(ChatMessagePayloadSchema, raw);
    const msg = await this.chatService.sendMessage({
      roomId: payload.roomId,
      userId: socket.data.userId,
      body: payload.body,
    });
    this.io.to(payload.roomId).emit(WS_EVENTS.CHAT_MESSAGE_RECEIVED, msg);
    return msg;
  }

  private async handleReaction(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(ReactionPayloadSchema, raw);
    const event = {
      userId: socket.data.userId,
      username: socket.data.username,
      emoji: payload.emoji,
      sentAtMs: Date.now(),
    };
    this.io.to(payload.roomId).emit(WS_EVENTS.REACTION_RECEIVED, event);
    return event;
  }

  private async handlePingSync(socket: WatchPartySocket, raw: unknown) {
    const payload = this.parse(PingSyncPayloadSchema, raw);
    const pong = {
      clientSendMs: payload.clientSendMs,
      serverNowMs: Date.now(),
    };
    socket.emit(WS_EVENTS.PONG_SYNC, pong);
    return pong;
  }

  private async handleDisconnect(socket: WatchPartySocket): Promise<void> {
    await this.redis.del(RedisKeys.socketSession(socket.id)).catch(() => undefined);
    await this.leaveCurrentRoom(socket, true);
  }

  private async leaveCurrentRoom(socket: WatchPartySocket, isDisconnect: boolean): Promise<void> {
    const roomId = socket.data.currentRoomId;
    if (!roomId) return;

    socket.data.currentRoomId = undefined;
    await socket.leave(roomId);

    const res = await this.roomService
      .leaveRoom({
        roomId,
        userId: socket.data.userId,
        isDisconnect,
      })
      .catch(() => null);

    if (res) {
      socket.to(roomId).emit(WS_EVENTS.USER_LEFT, {
        userId: res.leftParticipant.userId,
        username: res.leftParticipant.username,
        participants: res.participants,
      });
    }
  }

  private parse<T>(schema: { parse: (input: unknown) => T }, raw: unknown): T {
    return schema.parse(raw);
  }

  private async guard<T>(
    socket: WatchPartySocket,
    ack: AckFn<T>,
    rateLimit: boolean,
    fn: () => Promise<T>,
  ): Promise<void> {
    try {
      if (rateLimit) {
        const ip = socket.handshake.address || "unknown";
        const deviceId =
          (socket.handshake.auth?.deviceId as string | undefined)?.slice(0, 64) ||
          (socket.handshake.headers["user-agent"] ?? "unknown").slice(0, 64);
        await this.rateLimiter.consumeKey(`ratelimit:ws:${ip}:${deviceId}`);
      }
      const data = await fn();
      ack?.({ ok: true, data });
    } catch (err) {
      const appErr =
        err instanceof AppError
          ? err
          : err instanceof ZodError
            ? new AppError("VALIDATION_ERROR", err.issues.map((e) => e.message).join("; "))
            : new AppError("INTERNAL_ERROR", "Unexpected server error");

      if (appErr.code === "INTERNAL_ERROR") {
        console.error("[ws] internal error:", err);
      }

      const ackErr = appErr.toAckError();
      socket.emit(WS_EVENTS.ERROR_EVENT, ackErr);
      ack?.({ ok: false, error: ackErr });
    }
  }
}
