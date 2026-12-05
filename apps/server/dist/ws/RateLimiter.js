import { RedisKeys } from "@watchparty/shared";
import { AppError } from "../domain/errors.js";
/**
 * Atomic Redis Lua Token Bucket rate limiter.
 *
 * KEYS[1] = ratelimit:ws:{socketId}
 * ARGV[1] = capacity (max burst tokens)
 * ARGV[2] = refillRatePerMs (tokens per millisecond)
 * ARGV[3] = nowMs
 * ARGV[4] = ttlSeconds
 *
 * Returns { allowed (1|0), remainingTokens, retryAfterMs }
 */
const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refillRatePerMs = tonumber(ARGV[2])
local nowMs = tonumber(ARGV[3])
local ttlSeconds = tonumber(ARGV[4])

local data = redis.call("HMGET", key, "tokens", "lastRefillMs")
local tokens = tonumber(data[1])
local lastRefillMs = tonumber(data[2])

if tokens == nil or lastRefillMs == nil then
  tokens = capacity
  lastRefillMs = nowMs
else
  local elapsedMs = math.max(0, nowMs - lastRefillMs)
  tokens = math.min(capacity, tokens + (elapsedMs * refillRatePerMs))
  lastRefillMs = nowMs
end

local allowed = 0
local retryAfterMs = 0

if tokens >= 1 then
  tokens = tokens - 1
  allowed = 1
else
  retryAfterMs = math.ceil((1 - tokens) / refillRatePerMs)
end

redis.call("HSET", key, "tokens", tostring(tokens), "lastRefillMs", tostring(lastRefillMs))
redis.call("EXPIRE", key, ttlSeconds)

return { allowed, math.floor(tokens), retryAfterMs }
`;
export class RateLimiter {
    redis;
    capacity;
    refillRatePerMs;
    ttlSeconds;
    constructor(redis, maxEvents, windowSec) {
        this.redis = redis;
        this.capacity = Math.max(1, maxEvents);
        this.refillRatePerMs = this.capacity / (Math.max(1, windowSec) * 1000);
        this.ttlSeconds = Math.max(10, windowSec * 2);
    }
    async consume(socketId) {
        const key = RedisKeys.socketRateLimit(socketId);
        const result = (await this.redis.eval(TOKEN_BUCKET_LUA, 1, key, String(this.capacity), String(this.refillRatePerMs), String(Date.now()), String(this.ttlSeconds)));
        const allowed = Number(result[0]);
        const retryAfterMs = Number(result[2] ?? 0);
        if (allowed !== 1) {
            throw new AppError("RATE_LIMITED", `Rate limit exceeded. Try again in ${Math.max(1, Math.ceil(retryAfterMs / 1000))}s`);
        }
    }
}
//# sourceMappingURL=RateLimiter.js.map