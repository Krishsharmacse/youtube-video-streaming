import { createServer } from "node:http";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { TokenService } from "./auth/token.js";
import { loadEnv } from "./config/env.js";
import { PostgresClient } from "./db/postgres.js";
import { closeRedisClients, createRedisClients } from "./db/redis.js";
import { RoomManager } from "./domain/RoomManager.js";
import { QueueProducer } from "./queues/QueueProducer.js";
import { createApiRouter } from "./routes/api.js";
import { AccessControlService } from "./services/AccessControlService.js";
import { ApprovalService } from "./services/ApprovalService.js";
import { AuthService } from "./services/AuthService.js";
import { ChatService } from "./services/ChatService.js";
import { EmailService } from "./services/EmailService.js";
import { PlaybackSyncService } from "./services/PlaybackSyncService.js";
import { RoomService } from "./services/RoomService.js";
import { MessageHandler } from "./ws/MessageHandler.js";
import { RateLimiter } from "./ws/RateLimiter.js";
import { SocketServer } from "./ws/SocketServer.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const pg = new PostgresClient(env.DATABASE_URL);
  const redisClients = createRedisClients(env.REDIS_URL);

  const tokenService = new TokenService(env.JWT_SECRET);
  const emailService = new EmailService(env);
  void emailService.verifyConnection();
  const authService = new AuthService(pg, redisClients.command, tokenService, emailService);
  const queues = new QueueProducer(redisClients.command, env);
  const roomManager = new RoomManager(redisClients.command, pg);
  const acl = new AccessControlService(queues);
  const playbackSync = new PlaybackSyncService(redisClients.command, roomManager, acl, queues);
  const roomService = new RoomService(pg, redisClients.command, roomManager, acl, queues);
  const approvalService = new ApprovalService(
    pg,
    redisClients.command,
    roomManager,
    acl,
    playbackSync,
    queues,
    env.APPROVAL_TTL_MS,
  );
  const chatService = new ChatService(roomManager, queues);
  const rateLimiter = new RateLimiter(
    redisClients.command,
    env.RATE_LIMIT_MAX_EVENTS,
    env.RATE_LIMIT_WINDOW_SEC,
  );

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "64kb" }));
  app.use(
    createApiRouter({
      pg,
      redis: redisClients,
      authService,
      roomService,
      tokenService,
    }),
  );

  const httpServer = createServer(app);
  const socketServer = new SocketServer(httpServer, env.CORS_ORIGIN, redisClients, tokenService);
  const messageHandler = new MessageHandler(
    socketServer.io,
    redisClients.command,
    roomService,
    playbackSync,
    approvalService,
    chatService,
    rateLimiter,
  );
  socketServer.attachHandler(messageHandler);

  httpServer.listen(env.PORT, () => {
    console.log(`[gateway] HTTP + WebSocket server listening on port ${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[gateway] received ${signal}, shutting down gracefully...`);
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await queues.close();
    await closeRedisClients(redisClients);
    await pg.close();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("[gateway] fatal startup error:", err);
  process.exit(1);
});
