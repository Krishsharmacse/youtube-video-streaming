import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Redis } from "ioredis";
import type { TokenService } from "../auth/token.js";
import type { PostgresClient } from "../db/postgres.js";
import { AppError } from "../domain/errors.js";
import type { EmailService } from "./EmailService.js";

const scryptAsync = promisify(scrypt);
const OTP_TTL_SEC = 300;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  if (keyBuf.length !== derived.length) return false;
  return timingSafeEqual(keyBuf, derived);
}

export interface AuthResult {
  userId: string;
  username: string;
  email: string;
  token: string;
}

export interface Login2FAChallenge {
  requires2FA: true;
  challengeId: string;
  message: string;
}

type Stored2FAChallenge =
  | {
      type: "login";
      userId: string;
      username: string;
      email: string;
      otp: string;
    }
  | {
      type: "register";
      username: string;
      email: string;
      passwordHash: string;
      otp: string;
    };

export class AuthService {
  constructor(
    private readonly pg: PostgresClient,
    private readonly redis: Redis,
    private readonly tokenService: TokenService,
    private readonly emailService: EmailService,
  ) {}

  public async register(input: {
    username: string;
    email: string;
    password: string;
  }): Promise<Login2FAChallenge> {
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().slice(0, 40);

    const existing = await this.pg.query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1 LIMIT 1",
      [email],
    );
    if (existing.rows[0]) {
      throw new AppError("CONFLICT", "An account with this email already exists");
    }

    const passwordHash = await hashPassword(input.password);
    const challengeId = randomUUID();
    const otp = String(randomInt(100_000, 1_000_000));

    const payload: Stored2FAChallenge = {
      type: "register",
      username,
      email,
      passwordHash,
      otp,
    };

    await this.redis.set(`auth:2fa:${challengeId}`, JSON.stringify(payload), "EX", OTP_TTL_SEC);
    await this.emailService.send2FACode(email, username, otp);

    return {
      requires2FA: true,
      challengeId,
      message: "A 6-digit verification code has been sent to your email to complete registration.",
    };
  }

  public async login(input: { email: string; password: string }): Promise<Login2FAChallenge> {
    const email = input.email.trim().toLowerCase();
    const res = await this.pg.query<{
      id: string;
      username: string;
      email: string;
      password_hash: string | null;
    }>(
      `SELECT id, username, email, password_hash
       FROM users
       WHERE email = $1 AND is_guest = FALSE
       LIMIT 1`,
      [email],
    );

    const user = res.rows[0];
    if (!user || !user.password_hash) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password");
    }

    const valid = await verifyPassword(input.password, user.password_hash);
    if (!valid) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password");
    }

    const challengeId = randomUUID();
    const otp = String(randomInt(100_000, 1_000_000));

    const payload: Stored2FAChallenge = {
      type: "login",
      userId: user.id,
      username: user.username,
      email: user.email,
      otp,
    };

    await this.redis.set(`auth:2fa:${challengeId}`, JSON.stringify(payload), "EX", OTP_TTL_SEC);
    await this.emailService.send2FACode(user.email, user.username, otp);

    return {
      requires2FA: true,
      challengeId,
      message: "A 6-digit 2FA verification code has been sent to your email.",
    };
  }

  public async verify2FA(input: { challengeId: string; otp: string }): Promise<AuthResult> {
    const key = `auth:2fa:${input.challengeId}`;
    const raw = await this.redis.get(key);
    if (!raw) {
      throw new AppError("UNAUTHORIZED", "2FA challenge expired or invalid");
    }

    const record = JSON.parse(raw) as Stored2FAChallenge;
    if (record.otp !== input.otp.trim()) {
      throw new AppError("UNAUTHORIZED", "Invalid 2FA verification code");
    }

    await this.redis.del(key);

    if (record.type === "register") {
      const userId = randomUUID();
      await this.pg.query(
        `INSERT INTO users (id, username, email, password_hash, is_guest)
         VALUES ($1, $2, $3, $4, FALSE)`,
        [userId, record.username, record.email, record.passwordHash],
      );
      const token = this.tokenService.signSession({
        userId,
        username: record.username,
      });
      return {
        userId,
        username: record.username,
        email: record.email,
        token,
      };
    }

    const token = this.tokenService.signSession({
      userId: record.userId,
      username: record.username,
    });

    return {
      userId: record.userId,
      username: record.username,
      email: record.email,
      token,
    };
  }
}
