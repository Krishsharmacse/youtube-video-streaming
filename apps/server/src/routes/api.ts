import { UsernameSchema } from "@watchparty/shared";
import { Router, type NextFunction, type Request, type Response } from "express";
import { ZodError, z } from "zod";
import type { TokenService } from "../auth/token.js";
import type { PostgresClient } from "../db/postgres.js";
import type { RedisClients } from "../db/redis.js";
import { AppError } from "../domain/errors.js";
import type { RoomService } from "../services/RoomService.js";

const GuestAuthSchema = z.object({
  username: UsernameSchema,
  userId: z.string().uuid().optional(),
});

const CreateRoomSchema = z.object({
  username: UsernameSchema,
  userId: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  videoUrlOrId: z.string().trim().optional(),
  allowRequests: z.boolean().optional(),
});

export function createApiRouter(deps: {
  pg: PostgresClient;
  redis: RedisClients;
  roomService: RoomService;
  tokenService: TokenService;
}): Router {
  const router = Router();

  router.get("/healthz", (_req, res) => {
    res.json({ ok: true, service: "watchparty-gateway", timestamp: new Date().toISOString() });
  });

  router.get("/readyz", async (_req, res) => {
    const [pgOk, redisOk] = await Promise.all([
      deps.pg.ping(),
      deps.redis.command
        .ping()
        .then((r) => r === "PONG")
        .catch(() => false),
    ]);
    const ready = pgOk && redisOk;
    res.status(ready ? 200 : 503).json({
      ok: ready,
      checks: { postgres: pgOk, redis: redisOk },
    });
  });

  router.post("/api/auth/guest", async (req, res, next) => {
    try {
      const body = GuestAuthSchema.parse(req.body);
      const user = await deps.roomService.ensureGuestUser(body.username, body.userId);
      const token = deps.tokenService.signSession(user);
      res.status(200).json({ ...user, token });
    } catch (err) {
      next(err);
    }
  });

  router.post("/api/rooms", async (req, res, next) => {
    try {
      const body = CreateRoomSchema.parse(req.body);
      const created = await deps.roomService.createRoom({
        hostUserId: body.userId,
        username: body.username,
        title: body.title,
        videoUrlOrId: body.videoUrlOrId,
        allowRequests: body.allowRequests,
      });
      const token = deps.tokenService.signSession({
        userId: created.hostUserId,
        username: created.username,
      });
      res.status(201).json({ ...created, token });
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/rooms/:roomCode", async (req, res, next) => {
    try {
      const roomCode = req.params.roomCode ?? "";
      const summary = await deps.roomService.getRoomSummaryByCode(roomCode);
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/rooms/:roomId/messages", async (req, res, next) => {
    try {
      const roomId = z.string().uuid().parse(req.params.roomId);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));
      const result = await deps.pg.query<{
        id: string;
        room_id: string;
        user_id: string;
        username: string;
        body: string;
        created_at: Date;
      }>(
        `SELECT m.id, m.room_id, m.user_id, u.username, m.body, m.created_at
         FROM chat_messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.room_id = $1
         ORDER BY m.created_at DESC
         LIMIT $2`,
        [roomId, limit],
      );
      res.json({
        messages: result.rows.reverse().map((r) => ({
          id: r.id,
          roomId: r.room_id,
          userId: r.user_id,
          username: r.username,
          body: r.body,
          createdAtIso: new Date(r.created_at).toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  // Error handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({ ok: false, error: err.toAckError() });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: err.issues.map((e) => e.message).join("; "),
        },
      });
      return;
    }
    console.error("[http] unhandled error:", err);
    res.status(500).json({
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "Unexpected server error" },
    });
  });

  return router;
}
