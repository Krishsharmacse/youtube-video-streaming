import { randomUUID } from "node:crypto";
import {
  type ApprovalLifecycleJob,
  type AuditAction,
  type AuditEventJob,
  type PersistenceJob,
  QUEUE_NAMES,
  type RoomLifecycleJob,
} from "@watchparty/shared";
import { type Job, Queue } from "bullmq";
import type { Redis } from "ioredis";
import type { ServerEnv } from "../config/env.js";

export interface IQueueProducer {
  enqueuePlaybackFlush(roomId: string, expectedVersion: number): Promise<void>;
  enqueueParticipantSync(job: Extract<PersistenceJob, { type: "SYNC_PARTICIPANT_STATUS" }>): Promise<void>;
  enqueueChatBatch(job: Extract<PersistenceJob, { type: "PERSIST_CHAT_BATCH" }>): Promise<void>;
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

export class QueueProducer implements IQueueProducer {
  private readonly persistenceQueue: Queue<PersistenceJob>;
  private readonly approvalQueue: Queue<ApprovalLifecycleJob>;
  private readonly roomLifecycleQueue: Queue<RoomLifecycleJob>;
  private readonly auditQueue: Queue<AuditEventJob>;

  constructor(
    connection: Redis,
    private readonly env: Pick<
      ServerEnv,
      "PERSIST_DEBOUNCE_MS" | "HOST_RECONNECT_GRACE_MS" | "IDLE_ROOM_TTL_MS"
    >,
  ) {
    const defaultJobOptions = {
      removeOnComplete: 500,
      removeOnFail: 1000,
    };

    this.persistenceQueue = new Queue<PersistenceJob>(QUEUE_NAMES.ROOM_PERSISTENCE, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
      },
    });

    this.approvalQueue = new Queue<ApprovalLifecycleJob>(QUEUE_NAMES.APPROVAL_LIFECYCLE, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 3,
        backoff: { type: "fixed", delay: 2000 },
      },
    });

    this.roomLifecycleQueue = new Queue<RoomLifecycleJob>(QUEUE_NAMES.ROOM_LIFECYCLE, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
      },
    });

    this.auditQueue = new Queue<AuditEventJob>(QUEUE_NAMES.AUDIT_EVENTS, {
      connection,
      defaultJobOptions: {
        ...defaultJobOptions,
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
      },
    });
  }

  public async enqueuePlaybackFlush(roomId: string, expectedVersion: number): Promise<void> {
    // BullMQ deduplicates by jobId while delayed/waiting, collapsing rapid seeks into 1 DB flush
    const jobId = `flush-${roomId}`;
    const existing = await this.persistenceQueue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === "delayed" || state === "waiting") {
        await (existing as Job<PersistenceJob>).updateData({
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

    await this.persistenceQueue.add(
      "FLUSH_PLAYBACK_STATE",
      {
        type: "FLUSH_PLAYBACK_STATE",
        roomId,
        expectedVersion,
        triggeredAtMs: Date.now(),
      },
      {
        jobId,
        delay: this.env.PERSIST_DEBOUNCE_MS,
      },
    );
  }

  public async enqueueParticipantSync(
    job: Extract<PersistenceJob, { type: "SYNC_PARTICIPANT_STATUS" }>,
  ): Promise<void> {
    await this.persistenceQueue.add("SYNC_PARTICIPANT_STATUS", job);
  }

  public async enqueueChatBatch(
    job: Extract<PersistenceJob, { type: "PERSIST_CHAT_BATCH" }>,
  ): Promise<void> {
    await this.persistenceQueue.add("PERSIST_CHAT_BATCH", job);
  }

  public async enqueueApprovalExpiry(
    job: ApprovalLifecycleJob,
    delayMs: number,
  ): Promise<void> {
    await this.approvalQueue.add("EXPIRE_CHANGE_REQUEST", job, {
      jobId: `expire-req-${job.requestId}`,
      delay: delayMs,
    });
  }

  public async enqueueHostDisconnectGrace(
    roomId: string,
    disconnectedHostId: string,
  ): Promise<void> {
    const jobId = `host-grace-${roomId}-${disconnectedHostId}`;
    const existing = await this.roomLifecycleQueue.getJob(jobId);
    if (existing) {
      await existing.remove().catch(() => undefined);
    }

    await this.roomLifecycleQueue.add(
      "HOST_DISCONNECT_GRACE",
      {
        type: "HOST_DISCONNECT_GRACE",
        roomId,
        disconnectedHostId,
        graceDeadlineMs: Date.now() + this.env.HOST_RECONNECT_GRACE_MS,
      },
      {
        jobId,
        delay: this.env.HOST_RECONNECT_GRACE_MS,
      },
    );
  }

  public async enqueueIdleRoomCheck(roomId: string): Promise<void> {
    const jobId = `idle-room-${roomId}`;
    const existing = await this.roomLifecycleQueue.getJob(jobId);
    if (existing) {
      await existing.remove().catch(() => undefined);
    }
    await this.roomLifecycleQueue.add(
      "CLOSE_IDLE_ROOM",
      {
        type: "CLOSE_IDLE_ROOM",
        roomId,
        reason: "ALL_LEFT",
      },
      {
        jobId,
        delay: this.env.IDLE_ROOM_TTL_MS,
      },
    );
  }

  public async enqueueAuditEvent(input: {
    roomId: string;
    actorUserId: string | null;
    targetUserId: string | null;
    action: AuditAction;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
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

  public async close(): Promise<void> {
    await Promise.allSettled([
      this.persistenceQueue.close(),
      this.approvalQueue.close(),
      this.roomLifecycleQueue.close(),
      this.auditQueue.close(),
    ]);
  }
}
