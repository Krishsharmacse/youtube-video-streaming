import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { TokenService } from "../auth/token.js";
import type { RedisClients } from "../db/redis.js";
import type { MessageHandler } from "./MessageHandler.js";
export declare class SocketServer {
    private readonly redisClients;
    private readonly tokenService;
    readonly io: Server;
    constructor(httpServer: HttpServer, corsOrigin: string, redisClients: RedisClients, tokenService: TokenService);
    attachHandler(messageHandler: MessageHandler): void;
    private subscribeToWorkerNotifications;
}
//# sourceMappingURL=SocketServer.d.ts.map