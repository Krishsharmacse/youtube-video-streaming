import { createAdapter } from "@socket.io/redis-adapter";
import { RedisKeys, WS_EVENTS, type WorkerNotifyMessage } from "@watchparty/shared";
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { TokenService } from "../auth/token.js";
import type { RedisClients } from "../db/redis.js";
import type { MessageHandler, WatchPartySocket } from "./MessageHandler.js";

export class SocketServer {
  public readonly io: Server;

  constructor(
    httpServer: HttpServer,
    corsOrigin: string,
    private readonly redisClients: RedisClients,
    private readonly tokenService: TokenService,
  ) {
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
      const rawToken =
        (socket.handshake.auth?.token as string | undefined) ??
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
      } catch (err) {
        next(err instanceof Error ? err : new Error("UNAUTHORIZED"));
      }
    });
  }

  public attachHandler(messageHandler: MessageHandler): void {
    this.io.on("connection", (socket) => {
      messageHandler.registerSocket(socket as WatchPartySocket);
    });

    void this.subscribeToWorkerNotifications();
  }

  private async subscribeToWorkerNotifications(): Promise<void> {
    await this.redisClients.workerSub.subscribe(RedisKeys.workerNotifyChannel);
    this.redisClients.workerSub.on("message", (channel, raw) => {
      if (channel !== RedisKeys.workerNotifyChannel) return;
      try {
        const msg = JSON.parse(raw) as WorkerNotifyMessage;
        if (msg.event === "request_expired") {
          this.io.to(msg.roomId).emit(WS_EVENTS.REQUEST_REVIEWED, {
            requestId: msg.requestId,
            status: "EXPIRED",
          });
        } else if (msg.event === "host_auto_transferred") {
          this.io.to(msg.roomId).emit(WS_EVENTS.HOST_TRANSFERRED, {
            previousHostId: msg.previousHostId,
            newHostId: msg.newHostId,
            newHostUsername: msg.newHostUsername,
            automatic: true,
          });
        } else if (msg.event === "room_closed") {
          this.io.to(msg.roomId).emit(WS_EVENTS.ROOM_CLOSED, {
            roomId: msg.roomId,
            reason: msg.reason,
          });
        }
      } catch (err) {
        console.error("[ws] failed to parse worker notification:", err);
      }
    });
  }
}
