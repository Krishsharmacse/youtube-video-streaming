import { QUEUE_NAMES } from "@watchparty/shared";
import { Worker } from "bullmq";
export async function processAuditEvent(jobData, pg) {
    await pg.query(`INSERT INTO room_audit_logs (id, room_id, actor_user_id, target_user_id, action, metadata, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::timestamptz)
     ON CONFLICT (id) DO NOTHING`, [
        jobData.eventId,
        jobData.roomId,
        jobData.actorUserId,
        jobData.targetUserId,
        jobData.action,
        JSON.stringify(jobData.metadata),
        jobData.occurredAtIso,
    ]);
}
export function createAuditLogWorker(connection, pg) {
    return new Worker(QUEUE_NAMES.AUDIT_EVENTS, async (job) => processAuditEvent(job.data, pg), { connection, concurrency: 10 });
}
//# sourceMappingURL=AuditLogWorker.js.map