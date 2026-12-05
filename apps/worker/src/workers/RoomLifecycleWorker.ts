import {
  QUEUE_NAMES,
  RedisKeys,
  type RoomLifecycleJob,
  type RoomRole,
  type WorkerNotifyMessage,
} from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";

interface StoredParticipant {
  userId: string;
  username: string;
  role: RoomRole;
  socketId: string;
  joinedAtMs: number;
  online: boolean;
}

export async function processRoomLifecycleJob(
  jobData: RoomLifecycleJob,
  redis: Redis,
  pg: Pool,
): Promise<void> {
  const participantsRaw = await redis.hgetall(RedisKeys.roomParticipants(jobData.roomId));
  const participants = Object.values(participantsRaw).map(
    (raw) => JSON.parse(raw) as StoredParticipant,
  );

  if (jobData.type === "HOST_DISCONNECT_GRACE") {
    const currentHost = participants.find((p) => p.userId === jobData.disconnectedHostId);
    if (currentHost?.online) {
      // Host reconnected within grace window
      return;
    }

    const onlineCandidates = participants.filter(
      (p) => p.online && p.userId !== jobData.disconnectedHostId,
    );

    if (onlineCandidates.length === 0) {
      await closeRoom(jobData.roomId, "HOST_DISCONNECTED_EMPTY", redis, pg);
      return;
    }

    const rank = (role: RoomRole): number =>
      role === "MODERATOR" ? 0 : role === "PARTICIPANT" ? 1 : 2;
    onlineCandidates.sort((a, b) => rank(a.role) - rank(b.role) || a.joinedAtMs - b.joinedAtMs);

    const newHost = onlineCandidates[0];
    if (!newHost) return;

    newHost.role = "HOST";
    if (currentHost) {
      currentHost.role = "MODERATOR";
      await redis.hset(
        RedisKeys.roomParticipants(jobData.roomId),
        currentHost.userId,
        JSON.stringify(currentHost),
      );
    }

    await Promise.all([
      redis.hset(
        RedisKeys.roomParticipants(jobData.roomId),
        newHost.userId,
        JSON.stringify(newHost),
      ),
      redis.hset(RedisKeys.roomMeta(jobData.roomId), "hostUserId", newHost.userId),
      pg.query("UPDATE rooms SET host_user_id = $2 WHERE id = $1", [
        jobData.roomId,
        newHost.userId,
      ]),
      pg.query(
        "UPDATE room_participants SET role = 'HOST' WHERE room_id = $1 AND user_id = $2",
        [jobData.roomId, newHost.userId],
      ),
    ]);

    const msg: WorkerNotifyMessage = {
      event: "host_auto_transferred",
      roomId: jobData.roomId,
      previousHostId: jobData.disconnectedHostId,
      newHostId: newHost.userId,
      newHostUsername: newHost.username,
    };
    await redis.publish(RedisKeys.workerNotifyChannel, JSON.stringify(msg));
    return;
  }

  if (jobData.type === "CLOSE_IDLE_ROOM") {
    const anyOnline = participants.some((p) => p.online);
    if (anyOnline) return;
    await closeRoom(jobData.roomId, jobData.reason, redis, pg);
  }
}

async function closeRoom(
  roomId: string,
  reason: string,
  redis: Redis,
  pg: Pool,
): Promise<void> {
  const meta = await redis.hgetall(RedisKeys.roomMeta(roomId));
  await pg.query(
    "UPDATE rooms SET is_active = FALSE, closed_at = NOW() WHERE id = $1 AND is_active = TRUE",
    [roomId],
  );

  const pipeline = redis.pipeline();
  pipeline.hset(RedisKeys.roomMeta(roomId), "isActive", "false");
  if (meta.roomCode) {
    pipeline.del(RedisKeys.roomCodeIndex(meta.roomCode));
  }
  await pipeline.exec();

  const msg: WorkerNotifyMessage = {
    event: "room_closed",
    roomId,
    reason,
  };
  await redis.publish(RedisKeys.workerNotifyChannel, JSON.stringify(msg));
}

export function createRoomLifecycleWorker(
  connection: Redis,
  redis: Redis,
  pg: Pool,
): Worker<RoomLifecycleJob> {
  return new Worker<RoomLifecycleJob>(
    QUEUE_NAMES.ROOM_LIFECYCLE,
    async (job) => processRoomLifecycleJob(job.data, redis, pg),
    { connection, concurrency: 5 },
  );
}
