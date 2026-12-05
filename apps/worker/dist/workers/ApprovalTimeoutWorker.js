import { QUEUE_NAMES, RedisKeys, } from "@watchparty/shared";
import { Worker } from "bullmq";
export async function processApprovalExpiry(jobData, redis, pg) {
    const res = await pg.query(`UPDATE playback_requests
     SET status = 'EXPIRED', reviewed_at = NOW()
     WHERE id = $1 AND room_id = $2 AND status = 'PENDING'
     RETURNING id`, [jobData.requestId, jobData.roomId]);
    await redis.hdel(RedisKeys.roomRequests(jobData.roomId), jobData.requestId);
    if (res.rows.length === 0) {
        // Request was already approved, rejected, or expired
        return false;
    }
    const msg = {
        event: "request_expired",
        roomId: jobData.roomId,
        requestId: jobData.requestId,
        requesterId: jobData.requesterId,
    };
    await redis.publish(RedisKeys.workerNotifyChannel, JSON.stringify(msg));
    return true;
}
export function createApprovalTimeoutWorker(connection, redis, pg) {
    return new Worker(QUEUE_NAMES.APPROVAL_LIFECYCLE, async (job) => {
        await processApprovalExpiry(job.data, redis, pg);
    }, { connection, concurrency: 5 });
}
//# sourceMappingURL=ApprovalTimeoutWorker.js.map