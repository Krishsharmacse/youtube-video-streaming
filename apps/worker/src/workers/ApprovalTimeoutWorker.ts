import {
  type ApprovalLifecycleJob,
  QUEUE_NAMES,
  RedisKeys,
  type WorkerNotifyMessage,
} from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";

export async function processApprovalExpiry(
  jobData: ApprovalLifecycleJob,
  redis: Redis,
  pg: Pool,
): Promise<boolean> {
  const res = await pg.query<{ id: string }>(
    `UPDATE playback_requests
     SET status = 'EXPIRED', reviewed_at = NOW()
     WHERE id = $1 AND room_id = $2 AND status = 'PENDING'
     RETURNING id`,
    [jobData.requestId, jobData.roomId],
  );

  await redis.hdel(RedisKeys.roomRequests(jobData.roomId), jobData.requestId);

  if (res.rows.length === 0) {
    // Request was already approved, rejected, or expired
    return false;
  }

  const msg: WorkerNotifyMessage = {
    event: "request_expired",
    roomId: jobData.roomId,
    requestId: jobData.requestId,
    requesterId: jobData.requesterId,
  };
  await redis.publish(RedisKeys.workerNotifyChannel, JSON.stringify(msg));
  return true;
}

export function createApprovalTimeoutWorker(
  connection: Redis,
  redis: Redis,
  pg: Pool,
): Worker<ApprovalLifecycleJob> {
  return new Worker<ApprovalLifecycleJob>(
    QUEUE_NAMES.APPROVAL_LIFECYCLE,
    async (job) => {
      await processApprovalExpiry(job.data, redis, pg);
    },
    { connection, concurrency: 5 },
  );
}
