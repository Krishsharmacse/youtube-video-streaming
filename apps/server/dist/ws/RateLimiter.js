import { RedisKeys } from "@watchparty/shared";
import { AppError } from "../domain/errors.js";
export class RateLimiter {
    redis;
    maxEvents;
    windowSec;
    constructor(redis, maxEvents, windowSec) {
        this.redis = redis;
        this.maxEvents = maxEvents;
        this.windowSec = windowSec;
    }
    async consume(socketId) {
        const key = RedisKeys.socketRateLimit(socketId);
        const count = await this.redis.incr(key);
        if (count === 1) {
            await this.redis.expire(key, this.windowSec);
        }
        if (count > this.maxEvents) {
            throw new AppError("RATE_LIMITED", `Rate limit exceeded (max ${this.maxEvents} events per ${this.windowSec}s)`);
        }
    }
}
//# sourceMappingURL=RateLimiter.js.map