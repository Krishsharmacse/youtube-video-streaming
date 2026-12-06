import { Redis } from "ioredis";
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