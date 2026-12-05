import { type RoomRole } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import { Participant } from "./Participant.js";
import { Room, type RoomMetadata } from "./Room.js";
export declare class RoomManager {
    private readonly redis;
    private readonly pg;
    constructor(redis: Redis, pg: PostgresClient);
    resolveRoomIdByCode(roomCode: string): Promise<string | null>;
    loadRoom(roomId: string): Promise<Room>;
    saveRoomMetaToRedis(meta: RoomMetadata): Promise<void>;
    saveParticipantToRedis(roomId: string, participant: Participant): Promise<void>;
    removeParticipantFromRedis(roomId: string, userId: string): Promise<void>;
    isUserBanned(roomId: string, userId: string): Promise<boolean>;
    banUser(roomId: string, userId: string): Promise<void>;
    setHostInRedis(roomId: string, newHostUserId: string): Promise<void>;
    getParticipantRole(roomId: string, userId: string): Promise<RoomRole | null>;
    private hydrateRoomFromPostgres;
}
//# sourceMappingURL=RoomManager.d.ts.map