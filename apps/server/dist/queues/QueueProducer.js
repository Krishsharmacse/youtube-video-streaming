import { randomUUID } from "node:crypto";
import { QUEUE_NAMES, } from "@watchparty/shared";
import { Queue } from "bullmq";
export class QueueProducer {
    env;
    persistenceQueue;
    approvalQueue;
    roomLifecycleQueue;
    auditQueue;
    constructor(connection, env) {
        this.env = env;
        const defaultJobOptions = {
            removeOnComplete: 500,
            removeOnFail: 1000,
        };
        this.persistenceQueue = new Queue(QUEUE_NAMES.ROOM_PERSISTENCE, {
            connection,
            defaultJobOptions: {
                ...defaultJobOptions,
                attempts: 5,
                backoff: { type: "exponential", delay: 1000 },
            },
        });
        this.approvalQueue = new Queue(QUEUE_NAMES.APPROVAL_LIFECYCLE, {
            connection,
            defaultJobOptions: {
                ...defaultJobOptions,
                attempts: 3,
                backoff: { type: "fixed", delay: 2000 },
            },
        });
        this.roomLifecycleQueue = new Queue(QUEUE_NAMES.ROOM_LIFECYCLE, {
            connection,
            defaultJobOptions: {
                ...defaultJobOptions,
                attempts: 3,
                backoff: { type: "exponential", delay: 2000 },
            },
        });
        this.auditQueue = new Queue(QUEUE_NAMES.AUDIT_EVENTS, {
            connection,
            defaultJobOptions: {
                ...defaultJobOptions,
                attempts: 5,
                backoff: { type: "exponential", delay: 1000 },
            },
        });
    }
    async enqueuePlaybackFlush(roomId, expectedVersion) {
        // BullMQ deduplicates by jobId while delayed/waiting, collapsing rapid seeks into 1 DB flush
        const jobId = `flush-${roomId}`;
        const existing = await this.persistenceQueue.getJob(jobId);
        if (existing) {
            const state = await existing.getState();
            if (state === "delayed" || state === "waiting") {
                await existing.updateData({
                    type: "FLUSH_PLAYBACK_STATE",
                    roomId,
                    expectedVersion,
                    triggeredAtMs: Date.now(),
                });
                return;
            }
            if (state === "completed" || state === "failed") {
                await existing.remove().catch(() => undefined);
            }
        }
        await this.persistenceQueue.add("FLUSH_PLAYBACK_STATE", {
            type: "FLUSH_PLAYBACK_STATE",
            roomId,
            expectedVersion,
            triggeredAtMs: Date.now(),
        }, {
            jobId,
            delay: this.env.PERSIST_DEBOUNCE_MS,
        });
    }
    async enqueueParticipantSync(job) {
        await this.persistenceQueue.add("SYNC_PARTICIPANT_STATUS", job);
    }
    async enqueueChatBatch(job) {
        await this.persistenceQueue.add("PERSIST_CHAT_BATCH", job);
    }
    async enqueueApprovalExpiry(job, delayMs) {
        await this.approvalQueue.add("EXPIRE_CHANGE_REQUEST", job, {
            jobId: `expire-req-${job.requestId}`,
            delay: delayMs,
        });
    }
    async enqueueHostDisconnectGrace(roomId, disconnectedHostId) {
        const jobId = `host-grace-${roomId}-${disconnectedHostId}`;
        const existing = await this.roomLifecycleQueue.getJob(jobId);
        if (existing) {
            await existing.remove().catch(() => undefined);
        }
        await this.roomLifecycleQueue.add("HOST_DISCONNECT_GRACE", {
            type: "HOST_DISCONNECT_GRACE",
            roomId,
            disconnectedHostId,
            graceDeadlineMs: Date.now() + this.env.HOST_RECONNECT_GRACE_MS,
        }, {
            jobId,
            delay: this.env.HOST_RECONNECT_GRACE_MS,
        });
    }
    async enqueueIdleRoomCheck(roomId) {
        const jobId = `idle-room-${roomId}`;
        const existing = await this.roomLifecycleQueue.getJob(jobId);
        if (existing) {
            await existing.remove().catch(() => undefined);
        }
        await this.roomLifecycleQueue.add("CLOSE_IDLE_ROOM", {
            type: "CLOSE_IDLE_ROOM",
            roomId,
            reason: "ALL_LEFT",
        }, {
            jobId,
            delay: this.env.IDLE_ROOM_TTL_MS,
        });
    }
    async enqueueAuditEvent(input) {
        await this.auditQueue.add("AUDIT_EVENT", {
            eventId: randomUUID(),
            roomId: input.roomId,
            actorUserId: input.actorUserId,
            targetUserId: input.targetUserId,
            action: input.action,
            metadata: input.metadata ?? {},
            occurredAtIso: new Date().toISOString(),
        });
    }
    async close() {
        await Promise.allSettled([
            this.persistenceQueue.close(),
            this.approvalQueue.close(),
            this.roomLifecycleQueue.close(),
            this.auditQueue.close(),
        ]);
    }
}
//# sourceMappingURL=QueueProducer.js.map