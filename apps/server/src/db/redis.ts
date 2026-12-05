import { Redis } from "ioredis";

/**
 * Atomic Redis Lua script to mutate playback state and increment monotonic version.
 * Prevents read-modify-write race conditions across horizontally scaled WS gateways.
 *
 * KEYS[1] = room:{roomId}:state
 * ARGV[1] = videoId (empty string keeps existing)
 * ARGV[2] = playState
 * ARGV[3] = baseTimeSec
 * ARGV[4] = playbackRate
 * ARGV[5] = serverTimestampMs
 * ARGV[6] = updatedBy
 * ARGV[7] = ttlSeconds
 */
export const UPDATE_PLAYBACK_LUA = `
local key = KEYS[1]
local videoId = ARGV[1]
local playState = ARGV[2]
local baseTimeSec = ARGV[3]
local playbackRate = ARGV[4]
local serverTimestampMs = ARGV[5]
local updatedBy = ARGV[6]
local ttlSeconds = tonumber(ARGV[7]) or 86400

if videoId == "__KEEP__" then
  videoId = redis.call("HGET", key, "videoId") or ""
end

local newVersion = redis.call("HINCRBY", key, "version", 1)
redis.call("HSET", key,
  "videoId", videoId,
  "playState", playState,
  "baseTimeSec", baseTimeSec,
  "playbackRate", playbackRate,
  "serverTimestampMs", serverTimestampMs,
  "updatedBy", updatedBy
)
redis.call("EXPIRE", key, ttlSeconds)
return { newVersion, videoId }
`;

export interface RedisClients {
  command: Redis;
  pub: Redis;
  sub: Redis;
  workerSub: Redis;
}

export function createRedisClients(redisUrl: string): RedisClients {
  const baseOpts = {
    maxRetriesPerRequest: null as number | null,
    enableReadyCheck: true,
    lazyConnect: false,
  };

  const command = new Redis(redisUrl, baseOpts);
  const pub = command.duplicate();
  const sub = command.duplicate();
  const workerSub = command.duplicate();

  return { command, pub, sub, workerSub };
}

export async function closeRedisClients(clients: RedisClients): Promise<void> {
  await Promise.allSettled([
    clients.command.quit(),
    clients.pub.quit(),
    clients.sub.quit(),
    clients.workerSub.quit(),
  ]);
}
