import { type AuditEventJob, QUEUE_NAMES } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";

export async function processAuditEvent(jobData: AuditEventJob, pg: Pool): Promise<void> {
  await pg.query(
    `INSERT INTO room_audit_logs (id, room_id, actor_user_id, target_user_id, action, metadata, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      jobData.eventId,
      jobData.roomId,
      jobData.actorUserId,
      jobData.targetUserId,
      jobData.action,
      JSON.stringify(jobData.metadata),
      jobData.occurredAtIso,
    ],
  );
}

export function createAuditLogWorker(connection: Redis, pg: Pool): Worker<AuditEventJob> {
  return new Worker<AuditEventJob>(
    QUEUE_NAMES.AUDIT_EVENTS,
    async (job) => processAuditEvent(job.data, pg),
    { connection, concurrency: 10 },
  );
}
