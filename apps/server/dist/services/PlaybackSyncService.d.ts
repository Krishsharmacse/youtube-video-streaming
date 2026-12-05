import { type PlaybackStateDTO } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
import type { AccessControlService } from "./AccessControlService.js";
export declare class PlaybackSyncService {
    private readonly redis;
    private readonly roomManager;
    private readonly acl;
    private readonly queues;
    constructor(redis: Redis, roomManager: RoomManager, acl: AccessControlService, queues: IQueueProducer);
    play(roomId: string, actorUserId: string, explicitTimeSec?: number): Promise<PlaybackStateDTO>;
    pause(roomId: string, actorUserId: string, timeSec: number): Promise<PlaybackStateDTO>;
    seek(roomId: string, actorUserId: string, timeSec: number): Promise<PlaybackStateDTO>;
    changeVideo(roomId: string, actorUserId: string, rawVideoInput: string): Promise<PlaybackStateDTO>;
    private commitPlaybackMutation;
}
//# sourceMappingURL=PlaybackSyncService.d.ts.map