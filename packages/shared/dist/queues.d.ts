import type { ParticipantStatus, RoomRole } from "./roles.js";
export declare const QUEUE_NAMES: {
    readonly ROOM_PERSISTENCE: "room-persistence";
    readonly APPROVAL_LIFECYCLE: "approval-lifecycle";
    readonly ROOM_LIFECYCLE: "room-lifecycle";
    readonly AUDIT_EVENTS: "audit-events";
    readonly DEAD_LETTER: "dead-letter";
};
export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];
export type PersistenceJob = {
    type: "FLUSH_PLAYBACK_STATE";
    roomId: string;
    expectedVersion: number;
    triggeredAtMs: number;
} | {
    type: "PERSIST_CHAT_BATCH";
    roomId: string;
    messages: Array<{
        id: string;
        userId: string;
        username: string;
        body: string;
        createdAtIso: string;
    }>;
} | {
    type: "SYNC_PARTICIPANT_STATUS";
    roomId: string;
    userId: string;
    role: RoomRole;
    status: ParticipantStatus;
    updatedAtIso: string;
};
export type ApprovalLifecycleJob = {
    type: "EXPIRE_CHANGE_REQUEST";
    requestId: string;
    roomId: string;
    requesterId: string;
    expiresAtMs: number;
};
export type RoomLifecycleJob = {
    type: "HOST_DISCONNECT_GRACE";
    roomId: string;
    disconnectedHostId: string;
    graceDeadlineMs: number;
} | {
    type: "CLOSE_IDLE_ROOM";
    roomId: string;
    reason: "IDLE_TIMEOUT" | "ALL_LEFT";
};
export type AuditAction = "ROOM_CREATED" | "ROLE_ASSIGNED" | "PARTICIPANT_REMOVED" | "HOST_TRANSFERRED" | "VIDEO_CHANGED" | "REQUEST_APPROVED" | "REQUEST_REJECTED" | "PERMISSION_DENIED";
export type AuditEventJob = {
    eventId: string;
    roomId: string;
    actorUserId: string | null;
    targetUserId: string | null;
    action: AuditAction;
    metadata: Record<string, unknown>;
    occurredAtIso: string;
};
export type DeadLetterJob = {
    sourceQueue: QueueName;
    jobName: string;
    jobId: string | undefined;
    payload: unknown;
    errorMessage: string;
    stack?: string;
    failedAtIso: string;
};
//# sourceMappingURL=queues.d.ts.map