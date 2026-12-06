import { type ChangeRequestDTO, type PlaybackStateDTO, type RequestActionType, type RequestDecision } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { PostgresClient } from "../db/postgres.js";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";
import type { PlaybackSyncService } from "./PlaybackSyncService.js";
export declare class ApprovalService {
    private readonly pg;
    private readonly redis;
    private readonly roomManager;
    private readonly acl;
    private readonly playbackSync;
    private readonly queues;
    private readonly approvalTtlMs;
    constructor(pg: PostgresClient, redis: Redis, roomManager: RoomManager, acl: AccessControlService, playbackSync: PlaybackSyncService, queues: IQueueProducer, approvalTtlMs: number);
    requestChange(input: {
        roomId: string;
        requesterId: string;
        actionType: RequestActionType;
        payload: {
            time?: number;
            videoId?: string;
        };
    }): Promise<ChangeRequestDTO>;
    reviewRequest(input: {
        roomId: string;
        reviewerId: string;
        requestId: string;
        decision: RequestDecision;
    }): Promise<{
        request: ChangeRequestDTO;
        playback?: PlaybackStateDTO;
    }>;
    private executeApprovedAction;
    private validateRequestPayload;
}
//# sourceMappingURL=ApprovalService.d.ts.map