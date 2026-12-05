import {
  type ChangeRequestDTO,
  RedisKeys,
  type RoomRole,
} from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import { AppError } from "./errors.js";
import { Participant } from "./Participant.js";
import { PlaybackState } from "./PlaybackState.js";
import { Room, type RoomMetadata } from "./Room.js";

const ROOM_TTL_SEC = 86_400; // 24 hours

interface DbRoomRow {
  id: string;
  room_code: string;
  title: string;
  host_user_id: string;
  is_active: boolean;
  allow_requests: boolean;
  max_capacity: number;
}

interface DbPlaybackRow {
  video_id: string;
  play_state: "PLAYING" | "PAUSED" | "BUFFERING" | "ENDED";
  base_time_sec: number;
  playback_rate: number;
  version: string;
  state_updated_at: Date;
  updated_by_user_id: string | null;
}

export class RoomManager {
  constructor(
    private readonly redis: Redis,
    private readonly pg: PostgresClient,
  ) {}

  public async resolveRoomIdByCode(roomCode: string): Promise<string | null> {
    const normalized = roomCode.trim().toUpperCase();
    const cachedId = await this.redis.get(RedisKeys.roomCodeIndex(normalized));
    if (cachedId) return cachedId;

    const res = await this.pg.query<{ id: string }>(
      "SELECT id FROM rooms WHERE room_code = $1 AND is_active = TRUE LIMIT 1",
      [normalized],
    );
    const id = res.rows[0]?.id ?? null;
    if (id) {
      await this.redis.set(RedisKeys.roomCodeIndex(normalized), id, "EX", ROOM_TTL_SEC);
    }
    return id;
  }

  public async loadRoom(roomId: string): Promise<Room> {
    const metaHash = await this.redis.hgetall(RedisKeys.roomMeta(roomId));
    let meta: RoomMetadata;

    if (metaHash && metaHash.id) {
      if (metaHash.isActive !== "true") {
        throw new AppError("NOT_FOUND", "Room is closed");
      }
      meta = {
        id: metaHash.id,
        roomCode: metaHash.roomCode ?? "",
        title: metaHash.title ?? "Watch Party",
        hostUserId: metaHash.hostUserId ?? "",
        allowRequests: metaHash.allowRequests !== "false",
        isActive: true,
        maxCapacity: Number(metaHash.maxCapacity ?? 100),
      };
    } else {
      meta = await this.hydrateRoomFromPostgres(roomId);
    }

    const [stateHash, participantsHash, requestsHash] = await Promise.all([
      this.redis.hgetall(RedisKeys.roomState(roomId)),
      this.redis.hgetall(RedisKeys.roomParticipants(roomId)),
      this.redis.hgetall(RedisKeys.roomRequests(roomId)),
    ]);

    const playback =
      stateHash && Object.keys(stateHash).length > 0
        ? PlaybackState.fromRedisHash(stateHash)
        : new PlaybackState({ updatedBy: meta.hostUserId });

    const participants = Object.values(participantsHash).map((raw) => Participant.fromJSON(raw));
    const nowMs = Date.now();
    const pendingRequests = Object.values(requestsHash)
      .map((raw) => JSON.parse(raw) as ChangeRequestDTO)
      .filter((req) => req.status === "PENDING" && req.expiresAtMs > nowMs);

    return new Room(meta, playback, participants, pendingRequests);
  }

  public async saveRoomMetaToRedis(meta: RoomMetadata): Promise<void> {
    const pipeline = this.redis.pipeline();
    pipeline.hset(RedisKeys.roomMeta(meta.id), {
      id: meta.id,
      roomCode: meta.roomCode,
      title: meta.title,
      hostUserId: meta.hostUserId,
      allowRequests: String(meta.allowRequests),
      isActive: String(meta.isActive),
      maxCapacity: String(meta.maxCapacity),
    });
    pipeline.expire(RedisKeys.roomMeta(meta.id), ROOM_TTL_SEC);
    pipeline.set(RedisKeys.roomCodeIndex(meta.roomCode), meta.id, "EX", ROOM_TTL_SEC);
    await pipeline.exec();
  }

  public async saveParticipantToRedis(roomId: string, participant: Participant): Promise<void> {
    const key = RedisKeys.roomParticipants(roomId);
    await this.redis
      .pipeline()
      .hset(key, participant.userId, JSON.stringify(participant.toJSON()))
      .expire(key, ROOM_TTL_SEC)
      .exec();
  }

  public async removeParticipantFromRedis(roomId: string, userId: string): Promise<void> {
    await this.redis.hdel(RedisKeys.roomParticipants(roomId), userId);
  }

  public async isUserBanned(roomId: string, userId: string): Promise<boolean> {
    const member = await this.redis.sismember(RedisKeys.roomBanned(roomId), userId);
    return member === 1;
  }

  public async banUser(roomId: string, userId: string): Promise<void> {
    await this.redis
      .pipeline()
      .sadd(RedisKeys.roomBanned(roomId), userId)
      .expire(RedisKeys.roomBanned(roomId), ROOM_TTL_SEC)
      .exec();
  }

  public async setHostInRedis(roomId: string, newHostUserId: string): Promise<void> {
    await this.redis.hset(RedisKeys.roomMeta(roomId), "hostUserId", newHostUserId);
  }

  public async getParticipantRole(roomId: string, userId: string): Promise<RoomRole | null> {
    const raw = await this.redis.hget(RedisKeys.roomParticipants(roomId), userId);
    if (!raw) return null;
    return Participant.fromJSON(raw).role;
  }

  private async hydrateRoomFromPostgres(roomId: string): Promise<RoomMetadata> {
    const roomRes = await this.pg.query<DbRoomRow>(
      `SELECT id, room_code, title, host_user_id, is_active, allow_requests, max_capacity
       FROM rooms WHERE id = $1 LIMIT 1`,
      [roomId],
    );
    const row = roomRes.rows[0];
    if (!row || !row.is_active) {
      throw new AppError("NOT_FOUND", "Watch room not found or no longer active");
    }

    const meta: RoomMetadata = {
      id: row.id,
      roomCode: row.room_code,
      title: row.title,
      hostUserId: row.host_user_id,
      allowRequests: row.allow_requests,
      isActive: row.is_active,
      maxCapacity: row.max_capacity,
    };

    const stateRes = await this.pg.query<DbPlaybackRow>(
      `SELECT video_id, play_state, base_time_sec, playback_rate, version, state_updated_at, updated_by_user_id
       FROM playback_state WHERE room_id = $1 LIMIT 1`,
      [roomId],
    );
    const stateRow = stateRes.rows[0];

    await this.saveRoomMetaToRedis(meta);

    if (stateRow) {
      await this.redis
        .pipeline()
        .hset(RedisKeys.roomState(roomId), {
          videoId: stateRow.video_id,
          playState: stateRow.play_state,
          baseTimeSec: String(stateRow.base_time_sec),
          playbackRate: String(stateRow.playback_rate),
          serverTimestampMs: String(new Date(stateRow.state_updated_at).getTime()),
          version: String(stateRow.version),
          updatedBy: stateRow.updated_by_user_id ?? meta.hostUserId,
        })
        .expire(RedisKeys.roomState(roomId), ROOM_TTL_SEC)
        .exec();
    }

    return meta;
  }
}
