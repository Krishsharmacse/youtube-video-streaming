import { type ApprovalLifecycleJob, type AuditAction, type PersistenceJob } from "@watchparty/shared";
import type { Redis } from "ioredis";
import type { ServerEnv } from "../config/env.js";
export interface IQueueProducer {
    enqueuePlaybackFlush(roomId: string, expectedVersion: number): Promise<void>;
    enqueueParticipantSync(job: Extract<PersistenceJob, {
        type: "SYNC_PARTICIPANT_STATUS";
    }>): Promise<void>;
    enqueueChatBatch(job: Extract<PersistenceJob, {
        type: "PERSIST_CHAT_BATCH";
    }>): Promise<void>;
    enqueueApprovalExpiry(job: ApprovalLifecycleJob, delayMs: number): Promise<void>;
    enqueueHostDisconnectGrace(roomId: string, disconnectedHostId: string): Promise<void>;
    enqueueIdleRoomCheck(roomId: string): Promise<void>;
    enqueueAuditEvent(input: {
        roomId: string;
        actorUserId: string | null;
        targetUserId: string | null;
        action: AuditAction;
        metadata?: Record<string, unknown>;
    }): Promise<void>;
    close(): Promise<void>;
}
export declare class QueueProducer implements IQueueProducer {
    private readonly env;
    private readonly persistenceQueue;
    private readonly approvalQueue;
    private readonly roomLifecycleQueue;
    private readonly auditQueue;
    constructor(connection: Redis, env: Pick<ServerEnv, "PERSIST_DEBOUNCE_MS" | "HOST_RECONNECT_GRACE_MS" | "IDLE_ROOM_TTL_MS">);
    enqueuePlaybackFlush(roomId: string, expectedVersion: number): Promise<void>;
    enqueueParticipantSync(job: Extract<PersistenceJob, {
        type: "SYNC_PARTICIPANT_STATUS";
    }>): Promise<void>;
    enqueueChatBatch(job: Extract<PersistenceJob, {
        type: "PERSIST_CHAT_BATCH";
    }>): Promise<void>;
    enqueueApprovalExpiry(job: ApprovalLifecycleJob, delayMs: number): Promise<void>;
    enqueueHostDisconnectGrace(roomId: string, disconnectedHostId: string): Promise<void>;
    enqueueIdleRoomCheck(roomId: string): Promise<void>;
    enqueueAuditEvent(input: {
        roomId: string;
        actorUserId: string | null;
        targetUserId: string | null;
        action: AuditAction;
        metadata?: Record<string, unknown>;
    }): Promise<void>;
    close(): Promise<void>;
}
//# sourceMappingURL=QueueProducer.d.ts.map