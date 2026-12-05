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
export declare const UPDATE_PLAYBACK_LUA = "\nlocal key = KEYS[1]\nlocal videoId = ARGV[1]\nlocal playState = ARGV[2]\nlocal baseTimeSec = ARGV[3]\nlocal playbackRate = ARGV[4]\nlocal serverTimestampMs = ARGV[5]\nlocal updatedBy = ARGV[6]\nlocal ttlSeconds = tonumber(ARGV[7]) or 86400\n\nif videoId == \"__KEEP__\" then\n  videoId = redis.call(\"HGET\", key, \"videoId\") or \"\"\nend\n\nlocal newVersion = redis.call(\"HINCRBY\", key, \"version\", 1)\nredis.call(\"HSET\", key,\n  \"videoId\", videoId,\n  \"playState\", playState,\n  \"baseTimeSec\", baseTimeSec,\n  \"playbackRate\", playbackRate,\n  \"serverTimestampMs\", serverTimestampMs,\n  \"updatedBy\", updatedBy\n)\nredis.call(\"EXPIRE\", key, ttlSeconds)\nreturn { newVersion, videoId }\n";
export interface RedisClients {
    command: Redis;
    pub: Redis;
    sub: Redis;
    workerSub: Redis;
}
export declare function createRedisClients(redisUrl: string): RedisClients;
export declare function closeRedisClients(clients: RedisClients): Promise<void>;
//# sourceMappingURL=redis.d.ts.map