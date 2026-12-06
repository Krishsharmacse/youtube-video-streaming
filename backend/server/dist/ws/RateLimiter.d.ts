import type { Redis } from "ioredis";
export declare class RateLimiter {
    private readonly redis;
    private readonly capacity;
    private readonly refillRatePerMs;
    private readonly ttlSeconds;
    constructor(redis: Redis, maxEvents: number, windowSec: number);
    consume(socketId: string): Promise<void>;
    consumeKey(key: string): Promise<void>;
}
//# sourceMappingURL=RateLimiter.d.ts.map