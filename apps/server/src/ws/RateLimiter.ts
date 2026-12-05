import { RedisKeys } from "@watchparty/shared";
import type { Redis } from "ioredis";
import { AppError } from "../domain/errors.js";

export class RateLimiter {
  constructor(
    private readonly redis: Redis,
    private readonly maxEvents: number,
    private readonly windowSec: number,
  ) {}

  public async consume(socketId: string): Promise<void> {
    const key = RedisKeys.socketRateLimit(socketId);
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, this.windowSec);
    }
    if (count > this.maxEvents) {
      throw new AppError(
        "RATE_LIMITED",
        `Rate limit exceeded (max ${this.maxEvents} events per ${this.windowSec}s)`,
      );
    }
  }
}
