import { randomBytes, randomUUID } from "node:crypto";
import {
  type AssignableRole,
  type ParticipantDTO,
  RedisKeys,
  type RoomSnapshotDTO,
  extractYouTubeVideoId,
} from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import { AppError } from "../domain/errors.js";
import { Participant } from "../domain/Participant.js";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(length = 6): string {
  const bytes = randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i] ?? 0;
    code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

export class RoomService {
  constructor(
    private readonly pg: PostgresClient,
    private readonly redis: Redis,
    private readonly roomManager: RoomManager,
    private readonly acl: AccessControlService,
    private readonly queues: IQueueProducer,
  ) {}

  public async ensureGuestUser(username: string, preferredUserId?: string): Promise<{
    userId: string;
    username: string;
  }> {
    const cleanName = username.trim().slice(0, 40) || "Guest";
    if (preferredUserId) {
      const existing = await this.pg.query<{ id: string }>(
        "SELECT id FROM users WHERE id = $1 LIMIT 1",
        [preferredUserId],
      );
      if (existing.rows[0]) {
        await this.pg.query(
          "UPDATE users SET username = $2, updated_at = NOW() WHERE id = $1",
          [preferredUserId, cleanName],
        );
        return { userId: preferredUserId, username: cleanName };
      }
    }

    const newId = randomUUID();
    await this.pg.query(
      "INSERT INTO users (id, username, is_guest) VALUES ($1, $2, TRUE)",
      [newId, cleanName],
    );
    return { userId: newId, username: cleanName };
  }

  public async createRoom(input: {
    hostUserId?: string;
    username: string;
    title?: string;
    videoUrlOrId?: string;
    allowRequests?: boolean;
  }): Promise<{
    roomId: string;
    roomCode: string;
    hostUserId: string;
    username: string;
    title: string;
    videoId: string;
  }> {
    const { userId: hostUserId, username } = await this.ensureGuestUser(
      input.username,
      input.hostUserId,
    );

    const videoId = input.videoUrlOrId ? extractYouTubeVideoId(input.videoUrlOrId) ?? "" : "";
    if (input.videoUrlOrId && !videoId) {
      throw new AppError("VALIDATION_ERROR", "Invalid YouTube video URL or ID");
    }

    const roomId = randomUUID();
    const roomCode = generateRoomCode(6);
    const title = (input.title?.trim() || `${username}'s Watch Party`).slice(0, 120);
    const allowRequests = input.allowRequests ?? true;
    const nowMs = Date.now();

    const client = await this.pg.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO rooms (id, room_code, title, host_user_id, is_active, allow_requests)
         VALUES ($1, $2, $3, $4, TRUE, $5)`,
        [roomId, roomCode, title, hostUserId, allowRequests],
      );
      await client.query(
        `INSERT INTO room_participants (room_id, user_id, role, status)
         VALUES ($1, $2, 'HOST', 'ACTIVE')`,
        [roomId, hostUserId],
      );
      await client.query(
        `INSERT INTO playback_state (room_id, video_id, play_state, base_time_sec, playback_rate, version, state_updated_at, updated_by_user_id)
         VALUES ($1, $2, 'PAUSED', 0, 1.0, 1, TO_TIMESTAMP($3 / 1000.0), $4)`,
        [roomId, videoId, nowMs, hostUserId],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    await this.roomManager.saveRoomMetaToRedis({
      id: roomId,
      roomCode,
      title,
      hostUserId,
      allowRequests,
      isActive: true,
      maxCapacity: 100,
    });

    await this.redis
      .pipeline()
      .hset(RedisKeys.roomState(roomId), {
        videoId,
        playState: "PAUSED",
        baseTimeSec: "0",
        playbackRate: "1",
        serverTimestampMs: String(nowMs),
        version: "1",
        updatedBy: hostUserId,
      })
      .expire(RedisKeys.roomState(roomId), 86_400)
      .exec();

    const hostParticipant = new Participant({
      userId: hostUserId,
      username,
      role: "HOST",
      socketId: "",
      joinedAtMs: nowMs,
      online: false,
    });
    await this.roomManager.saveParticipantToRedis(roomId, hostParticipant);

    await this.queues.enqueueAuditEvent({
      roomId,
      actorUserId: hostUserId,
      targetUserId: null,
      action: "ROOM_CREATED",
      metadata: { roomCode, title, videoId },
    });

    return { roomId, roomCode, hostUserId, username, title, videoId };
  }

  public async getRoomSummaryByCode(roomCode: string): Promise<{
    roomId: string;
    roomCode: string;
    title: string;
    allowRequests: boolean;
    participantCount: number;
    videoId: string;
  }> {
    const roomId = await this.roomManager.resolveRoomIdByCode(roomCode);
    if (!roomId) {
      throw new AppError("NOT_FOUND", `No active room found for code ${roomCode.toUpperCase()}`);
    }
    const room = await this.roomManager.loadRoom(roomId);
    return {
      roomId: room.id,
      roomCode: room.roomCode,
      title: room.title,
      allowRequests: room.allowRequests,
      participantCount: room.listParticipants().length,
      videoId: room.playback.videoId,
    };
  }

  public async joinRoom(input: {
    roomCode: string;
    userId: string;
    username: string;
    socketId: string;
  }): Promise<{
    snapshot: RoomSnapshotDTO;
    joinedParticipant: ParticipantDTO;
  }> {
    const roomId = await this.roomManager.resolveRoomIdByCode(input.roomCode);
    if (!roomId) {
      throw new AppError("NOT_FOUND", "Watch room not found or expired");
    }

    if (await this.roomManager.isUserBanned(roomId, input.userId)) {
      throw new AppError("BANNED", "You were removed from this room by the Host");
    }

    const room = await this.roomManager.loadRoom(roomId);
    const existing = room.getParticipant(input.userId);
    const role = existing
      ? existing.role
      : input.userId === room.hostUserId
        ? "HOST"
        : "PARTICIPANT";

    const participant = new Participant({
      userId: input.userId,
      username: input.username,
      role,
      socketId: input.socketId,
      joinedAtMs: existing?.joinedAtMs ?? Date.now(),
      online: true,
    });

    room.addOrReconnectParticipant(participant);
    await this.roomManager.saveParticipantToRedis(roomId, participant);

    await this.queues.enqueueParticipantSync({
      type: "SYNC_PARTICIPANT_STATUS",
      roomId,
      userId: participant.userId,
      role: participant.role,
      status: "ACTIVE",
      updatedAtIso: new Date().toISOString(),
    });

    return {
      snapshot: room.getSnapshot(participant.userId),
      joinedParticipant: participant.toDTO(),
    };
  }

  public async leaveRoom(input: {
    roomId: string;
    userId: string;
    isDisconnect: boolean;
  }): Promise<{
    leftParticipant: ParticipantDTO;
    participants: ParticipantDTO[];
  } | null> {
    const room = await this.roomManager.loadRoom(input.roomId).catch(() => null);
    if (!room) return null;

    const existing = room.getParticipant(input.userId);
    if (!existing) return null;

    if (input.isDisconnect) {
      room.markOffline(input.userId);
      await this.roomManager.saveParticipantToRedis(input.roomId, existing);
      if (existing.role === "HOST") {
        await this.queues.enqueueHostDisconnectGrace(input.roomId, existing.userId);
      }
    } else {
      room.removeParticipant(input.userId);
      await this.roomManager.removeParticipantFromRedis(input.roomId, input.userId);
      await this.queues.enqueueParticipantSync({
        type: "SYNC_PARTICIPANT_STATUS",
        roomId: input.roomId,
        userId: existing.userId,
        role: existing.role,
        status: "LEFT",
        updatedAtIso: new Date().toISOString(),
      });
    }

    if (room.getOnlineCount() === 0) {
      await this.queues.enqueueIdleRoomCheck(input.roomId);
    }

    return {
      leftParticipant: existing.toDTO(),
      participants: room.listParticipants().map((p) => p.toDTO()),
    };
  }

  public async assignRole(input: {
    roomId: string;
    actorUserId: string;
    targetUserId: string;
    role: AssignableRole;
  }): Promise<{
    updated: ParticipantDTO;
    participants: ParticipantDTO[];
  }> {
    const room = await this.roomManager.loadRoom(input.roomId);
    const actor = room.requireParticipant(input.actorUserId);
    await this.acl.assertManageRoles(input.roomId, actor);

    const target = room.assignRole(input.actorUserId, input.targetUserId, input.role);
    await this.roomManager.saveParticipantToRedis(input.roomId, target);

    await Promise.all([
      this.queues.enqueueParticipantSync({
        type: "SYNC_PARTICIPANT_STATUS",
        roomId: input.roomId,
        userId: target.userId,
        role: target.role,
        status: "ACTIVE",
        updatedAtIso: new Date().toISOString(),
      }),
      this.queues.enqueueAuditEvent({
        roomId: input.roomId,
        actorUserId: input.actorUserId,
        targetUserId: target.userId,
        action: "ROLE_ASSIGNED",
        metadata: { newRole: target.role },
      }),
    ]);

    return {
      updated: target.toDTO(),
      participants: room.listParticipants().map((p) => p.toDTO()),
    };
  }

  public async removeParticipant(input: {
    roomId: string;
    actorUserId: string;
    targetUserId: string;
  }): Promise<{
    removedSocketId: string;
    removedUserId: string;
    participants: ParticipantDTO[];
  }> {
    const room = await this.roomManager.loadRoom(input.roomId);
    const actor = room.requireParticipant(input.actorUserId);
    const target = room.getParticipant(input.targetUserId);
    if (!target) {
      throw new AppError("NOT_FOUND", "Participant not found in room");
    }

    await this.acl.assertRemoveParticipant(input.roomId, actor, target);

    room.removeParticipant(target.userId);
    await Promise.all([
      this.roomManager.removeParticipantFromRedis(input.roomId, target.userId),
      this.roomManager.banUser(input.roomId, target.userId),
      this.queues.enqueueParticipantSync({
        type: "SYNC_PARTICIPANT_STATUS",
        roomId: input.roomId,
        userId: target.userId,
        role: target.role,
        status: "REMOVED",
        updatedAtIso: new Date().toISOString(),
      }),
      this.queues.enqueueAuditEvent({
        roomId: input.roomId,
        actorUserId: input.actorUserId,
        targetUserId: target.userId,
        action: "PARTICIPANT_REMOVED",
        metadata: { targetUsername: target.username },
      }),
    ]);

    return {
      removedSocketId: target.socketId,
      removedUserId: target.userId,
      participants: room.listParticipants().map((p) => p.toDTO()),
    };
  }

  public async transferHost(input: {
    roomId: string;
    actorUserId: string;
    targetUserId: string;
  }): Promise<{
    previousHostId: string;
    newHostId: string;
    participants: ParticipantDTO[];
  }> {
    const room = await this.roomManager.loadRoom(input.roomId);
    const actor = room.requireParticipant(input.actorUserId);
    const target = room.getParticipant(input.targetUserId);
    if (!target) {
      throw new AppError("NOT_FOUND", "Target participant not found in room");
    }

    await this.acl.assertTransferHost(input.roomId, actor, target);
    const { previousHost, newHost } = room.transferHost(input.actorUserId, input.targetUserId);

    await Promise.all([
      this.roomManager.setHostInRedis(input.roomId, newHost.userId),
      this.roomManager.saveParticipantToRedis(input.roomId, previousHost),
      this.roomManager.saveParticipantToRedis(input.roomId, newHost),
      this.pg.query("UPDATE rooms SET host_user_id = $2 WHERE id = $1", [
        input.roomId,
        newHost.userId,
      ]),
      this.queues.enqueueParticipantSync({
        type: "SYNC_PARTICIPANT_STATUS",
        roomId: input.roomId,
        userId: previousHost.userId,
        role: previousHost.role,
        status: "ACTIVE",
        updatedAtIso: new Date().toISOString(),
      }),
      this.queues.enqueueParticipantSync({
        type: "SYNC_PARTICIPANT_STATUS",
        roomId: input.roomId,
        userId: newHost.userId,
        role: newHost.role,
        status: "ACTIVE",
        updatedAtIso: new Date().toISOString(),
      }),
      this.queues.enqueueAuditEvent({
        roomId: input.roomId,
        actorUserId: previousHost.userId,
        targetUserId: newHost.userId,
        action: "HOST_TRANSFERRED",
        metadata: { newHostUsername: newHost.username },
      }),
    ]);

    return {
      previousHostId: previousHost.userId,
      newHostId: newHost.userId,
      participants: room.listParticipants().map((p) => p.toDTO()),
    };
  }
}
