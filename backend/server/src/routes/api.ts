import { Router, type NextFunction, type Request, type Response } from "express";
import { ZodError, z } from "zod";
import type { SessionTokenPayload, TokenService } from "../auth/token.js";
import type { PostgresClient } from "../db/postgres.js";
import type { RedisClients } from "../db/redis.js";
import { AppError } from "../domain/errors.js";
import type { AuthService } from "../services/AuthService.js";
import type { RoomService } from "../services/RoomService.js";
import { RateLimiter } from "../ws/RateLimiter.js";

const RegisterSchema = z.object({
  username: z.string().trim().min(1).max(40),
  email: z.string().trim().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
});

const LoginSchema = z.object({
  email: z.string().trim().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

const Verify2FASchema = z.object({
  challengeId: z.string().uuid("Invalid challengeId"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
});

const GuestAuthSchema = z.object({
  username: z.string().trim().min(1).max(40),
  userId: z.string().uuid().optional(),
});

const CreateRoomSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  videoUrlOrId: z.string().trim().optional(),
  allowRequests: z.boolean().optional(),
});

interface AuthenticatedRequest extends Request {
  user?: SessionTokenPayload;
}

export function createApiRouter(deps: {
  pg: PostgresClient;
  redis: RedisClients;
  authService: AuthService;
  roomService: RoomService;
  tokenService: TokenService;
}): Router {
  const router = Router();

  const requireAuth = (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      next(new AppError("UNAUTHORIZED", "Authentication required"));
      return;
    }
    try {
      req.user = deps.tokenService.verifySession(token);
      next();
    } catch (err) {
      next(err);
    }
  };

  const httpRateLimit = (scope: string, maxRequests: number, windowSec: number) => {
    const limiter = new RateLimiter(deps.redis.command, maxRequests, windowSec);
    return async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      try {
        const forwarded = req.headers["x-forwarded-for"];
        const ip =
          (typeof forwarded === "string" ? forwarded.split(",")[0]?.trim() : undefined) ??
          req.ip ??
          "unknown";
        const deviceId =
          (req.headers["x-device-id"] as string | undefined)?.trim().slice(0, 64) ||
          (req.headers["user-agent"] ?? "unknown").slice(0, 64);
        const identity = req.user?.userId ? `${req.user.userId}:${ip}:${deviceId}` : `${ip}:${deviceId}`;
        await limiter.consumeKey(`ratelimit:http:${scope}:${identity}`);
        next();
      } catch (err) {
        next(err);
      }
    };
  };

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

  router.post("/api/auth/register", httpRateLimit("register", 5, 60), async (req, res, next) => {
    try {
      const body = RegisterSchema.parse(req.body);
      const auth = await deps.authService.register(body);
      res.status(201).json(auth);
    } catch (err) {
      next(err);
    }
  });

  router.post("/api/auth/login", httpRateLimit("login", 5, 60), async (req, res, next) => {
    try {
      const body = LoginSchema.parse(req.body);
      const challenge = await deps.authService.login(body);
      res.status(200).json(challenge);
    } catch (err) {
      next(err);
    }
  });

  router.post("/api/auth/verify-2fa", httpRateLimit("verify2fa", 5, 60), async (req, res, next) => {
    try {
      const body = Verify2FASchema.parse(req.body);
      const auth = await deps.authService.verify2FA(body);
      res.status(200).json(auth);
    } catch (err) {
      next(err);
    }
  });

  router.post("/api/auth/guest", httpRateLimit("guest", 10, 60), async (req, res, next) => {
    try {
      const body = GuestAuthSchema.parse(req.body);
      const user = await deps.roomService.ensureGuestUser(body.username, body.userId);
      const token = deps.tokenService.signSession(user);
      res.status(200).json({ ...user, token });
    } catch (err) {
      next(err);
    }
  });

  router.get("/api/auth/me", requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  router.post("/api/rooms", requireAuth, httpRateLimit("create_room", 10, 60), async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = CreateRoomSchema.parse(req.body);
      const user = req.user!;
      const created = await deps.roomService.createRoom({
        hostUserId: user.userId,
        username: user.username,
        title: body.title,
        videoUrlOrId: body.videoUrlOrId,
        allowRequests: body.allowRequests,
      });
      res.status(201).json(created);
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
