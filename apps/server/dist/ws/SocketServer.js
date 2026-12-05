import { createAdapter } from "@socket.io/redis-adapter";
import { RedisKeys, WS_EVENTS } from "@watchparty/shared";
import { Server } from "socket.io";
export class SocketServer {
    redisClients;
    tokenService;
    io;
    constructor(httpServer, corsOrigin, redisClients, tokenService) {
        this.redisClients = redisClients;
        this.tokenService = tokenService;
        this.io = new Server(httpServer, {
            cors: {
                origin: corsOrigin.split(",").map((s) => s.trim()),
                credentials: true,
            },
            transports: ["websocket", "polling"],
            pingInterval: 25_000,
            pingTimeout: 20_000,
        });
        this.io.adapter(createAdapter(redisClients.pub, redisClients.sub));
        // Authenticate Socket.IO handshake via JWT
        this.io.use((socket, next) => {
            const rawToken = socket.handshake.auth?.token ??
                socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, "");
            if (!rawToken) {
                next(new Error("UNAUTHORIZED: missing session token"));
                return;
            }
            try {
                const claims = this.tokenService.verifySession(rawToken);
                socket.data.userId = claims.userId;
                socket.data.username = claims.username;
                next();
            }
            catch (err) {
                next(err instanceof Error ? err : new Error("UNAUTHORIZED"));
            }
        });
    }
    attachHandler(messageHandler) {
        this.io.on("connection", (socket) => {
            messageHandler.registerSocket(socket);
        });
        void this.subscribeToWorkerNotifications();
    }
    async subscribeToWorkerNotifications() {
        await this.redisClients.workerSub.subscribe(RedisKeys.workerNotifyChannel);
        this.redisClients.workerSub.on("message", (channel, raw) => {
            if (channel !== RedisKeys.workerNotifyChannel)
                return;
            try {
                const msg = JSON.parse(raw);
                if (msg.event === "request_expired") {
                    this.io.to(msg.roomId).emit(WS_EVENTS.REQUEST_REVIEWED, {
                        requestId: msg.requestId,
                        status: "EXPIRED",
                    });
                }
                else if (msg.event === "host_auto_transferred") {
                    this.io.to(msg.roomId).emit(WS_EVENTS.HOST_TRANSFERRED, {
                        previousHostId: msg.previousHostId,
                        newHostId: msg.newHostId,
                        newHostUsername: msg.newHostUsername,
                        automatic: true,
                    });
                }
                else if (msg.event === "room_closed") {
                    this.io.to(msg.roomId).emit(WS_EVENTS.ROOM_CLOSED, {
                        roomId: msg.roomId,
                        reason: msg.reason,
                    });
                }
            }
            catch (err) {
                console.error("[ws] failed to parse worker notification:", err);
            }
        });
    }
}
//# sourceMappingURL=SocketServer.js.map