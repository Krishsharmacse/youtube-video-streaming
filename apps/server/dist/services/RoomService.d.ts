import { type AssignableRole, type ParticipantDTO, type RoomSnapshotDTO } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";
export declare class RoomService {
    private readonly pg;
    private readonly redis;
    private readonly roomManager;
    private readonly acl;
    private readonly queues;
    constructor(pg: PostgresClient, redis: Redis, roomManager: RoomManager, acl: AccessControlService, queues: IQueueProducer);
    ensureGuestUser(username: string, preferredUserId?: string): Promise<{
        userId: string;
        username: string;
    }>;
    createRoom(input: {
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
    }>;
    getRoomSummaryByCode(roomCode: string): Promise<{
        roomId: string;
        roomCode: string;
        title: string;
        allowRequests: boolean;
        participantCount: number;
        videoId: string;
    }>;
    joinRoom(input: {
        roomCode: string;
        userId: string;
        username: string;
        socketId: string;
    }): Promise<{
        snapshot: RoomSnapshotDTO;
        joinedParticipant: ParticipantDTO;
    }>;
    leaveRoom(input: {
        roomId: string;
        userId: string;
        isDisconnect: boolean;
    }): Promise<{
        leftParticipant: ParticipantDTO;
        participants: ParticipantDTO[];
    } | null>;
    assignRole(input: {
        roomId: string;
        actorUserId: string;
        targetUserId: string;
        role: AssignableRole;
    }): Promise<{
        updated: ParticipantDTO;
        participants: ParticipantDTO[];
    }>;
    removeParticipant(input: {
        roomId: string;
        actorUserId: string;
        targetUserId: string;
    }): Promise<{
        removedSocketId: string;
        removedUserId: string;
        participants: ParticipantDTO[];
    }>;
    transferHost(input: {
        roomId: string;
        actorUserId: string;
        targetUserId: string;
    }): Promise<{
        previousHostId: string;
        newHostId: string;
        participants: ParticipantDTO[];
    }>;
}
//# sourceMappingURL=RoomService.d.ts.map