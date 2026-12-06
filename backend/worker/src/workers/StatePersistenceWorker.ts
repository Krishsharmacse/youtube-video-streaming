import { type PersistenceJob, QUEUE_NAMES, RedisKeys } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";

export async function processPersistenceJob(
  jobData: PersistenceJob,
  redis: Redis,
  pg: Pool,
): Promise<void> {
  switch (jobData.type) {
    case "FLUSH_PLAYBACK_STATE": {
      const stateHash = await redis.hgetall(RedisKeys.roomState(jobData.roomId));
      if (!stateHash || Object.keys(stateHash).length === 0) return;

      const latestVersion = Number(stateHash.version ?? 0);
      if (latestVersion <= 0) return;

      const updatedAtMs = Number(stateHash.serverTimestampMs ?? Date.now());
      await pg.query(
        `INSERT INTO playback_state (
           room_id, video_id, play_state, base_time_sec, playback_rate, version, state_updated_at, updated_by_user_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, TO_TIMESTAMP($7 / 1000.0), $8)
         ON CONFLICT (room_id) DO UPDATE SET
           video_id = EXCLUDED.video_id,
           play_state = EXCLUDED.play_state,
           base_time_sec = EXCLUDED.base_time_sec,
           playback_rate = EXCLUDED.playback_rate,
           version = EXCLUDED.version,
           state_updated_at = EXCLUDED.state_updated_at,
           updated_by_user_id = EXCLUDED.updated_by_user_id
         WHERE playback_state.version < EXCLUDED.version`,
        [
          jobData.roomId,
          stateHash.videoId ?? "",
          stateHash.playState ?? "PAUSED",
          Number(stateHash.baseTimeSec ?? 0),
          Number(stateHash.playbackRate ?? 1.0),
          latestVersion,
          updatedAtMs,
          stateHash.updatedBy || null,
        ],
      );
      return;
    }

    case "SYNC_PARTICIPANT_STATUS": {
      await pg.query(
        `INSERT INTO users (id, username, is_guest)
         VALUES ($1, 'User', TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [jobData.userId],
      );
      await pg.query(
        `INSERT INTO room_participants (room_id, user_id, role, status, joined_at, left_at)
         VALUES ($1, $2, $3::room_role, $4::participant_status, $5::timestamptz, CASE WHEN $4::text = 'ACTIVE' THEN NULL ELSE $5::timestamptz END)
         ON CONFLICT (room_id, user_id) DO UPDATE SET
           role = EXCLUDED.role,
           status = EXCLUDED.status,
           left_at = CASE WHEN EXCLUDED.status = 'ACTIVE' THEN NULL ELSE EXCLUDED.left_at END`,
        [jobData.roomId, jobData.userId, jobData.role, jobData.status, jobData.updatedAtIso],
      );
      return;
    }

    case "PERSIST_CHAT_BATCH": {
      if (jobData.messages.length === 0) return;
      const ids = jobData.messages.map((m) => m.id);
      const roomIds = jobData.messages.map(() => jobData.roomId);
      const userIds = jobData.messages.map((m) => m.userId);
      const bodies = jobData.messages.map((m) => m.body);
      const timestamps = jobData.messages.map((m) => m.createdAtIso);

      await pg.query(
        `INSERT INTO chat_messages (id, room_id, user_id, body, created_at)
         SELECT * FROM UNNEST($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::timestamptz[])
         ON CONFLICT (id) DO NOTHING`,
        [ids, roomIds, userIds, bodies, timestamps],
      );
      return;
    }
  }
}

export function createStatePersistenceWorker(
  connection: Redis,
  redis: Redis,
  pg: Pool,
): Worker<PersistenceJob> {
  return new Worker<PersistenceJob>(
    QUEUE_NAMES.ROOM_PERSISTENCE,
    async (job) => processPersistenceJob(job.data, redis, pg),
    { connection, concurrency: 10 },
  );
}
