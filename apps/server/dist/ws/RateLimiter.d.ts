import type { Redis } from "ioredis";
export declare class RateLimiter {
    private readonly redis;
    private readonly maxEvents;
    private readonly windowSec;
    constructor(redis: Redis, maxEvents: number, windowSec: number);
    consume(socketId: string): Promise<void>;
}
//# sourceMappingURL=RateLimiter.d.ts.map