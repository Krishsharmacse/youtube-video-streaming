import { Router } from "express";
import type { TokenService } from "../auth/token.js";
import type { PostgresClient } from "../db/postgres.js";
import type { RedisClients } from "../db/redis.js";
import type { RoomService } from "../services/RoomService.js";
export declare function createApiRouter(deps: {
    pg: PostgresClient;
    redis: RedisClients;
    roomService: RoomService;
    tokenService: TokenService;
}): Router;
//# sourceMappingURL=api.d.ts.map