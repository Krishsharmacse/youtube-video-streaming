import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { AppError } from "../domain/errors.js";
const scryptAsync = promisify(scrypt);
const OTP_TTL_SEC = 300; // 5 minutes
async function hashPassword(password) {
    const salt = randomBytes(16).toString("hex");
    const derived = (await scryptAsync(password, salt, 64));
    return `${salt}:${derived.toString("hex")}`;
}
async function verifyPassword(password, storedHash) {
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex)
        return false;
    const keyBuf = Buffer.from(keyHex, "hex");
    const derived = (await scryptAsync(password, salt, 64));
    if (keyBuf.length !== derived.length)
        return false;
    return timingSafeEqual(keyBuf, derived);
}
export class AuthService {
    pg;
    redis;
    tokenService;
    emailService;
    constructor(pg, redis, tokenService, emailService) {
        this.pg = pg;
        this.redis = redis;
        this.tokenService = tokenService;
        this.emailService = emailService;
    }
    async register(input) {
        const email = input.email.trim().toLowerCase();
        const username = input.username.trim().slice(0, 40);
        const existing = await this.pg.query("SELECT id FROM users WHERE email = $1 LIMIT 1", [email]);
        if (existing.rows[0]) {
            throw new AppError("CONFLICT", "An account with this email already exists");
        }
        const userId = randomUUID();
        const passwordHash = await hashPassword(input.password);
        await this.pg.query(`INSERT INTO users (id, username, email, password_hash, is_guest)
       VALUES ($1, $2, $3, $4, FALSE)`, [userId, username, email, passwordHash]);
        const token = this.tokenService.signSession({ userId, username });
        return { userId, username, email, token };
    }
    async login(input) {
        const email = input.email.trim().toLowerCase();
        const res = await this.pg.query(`SELECT id, username, email, password_hash
       FROM users
       WHERE email = $1 AND is_guest = FALSE
       LIMIT 1`, [email]);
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
        await this.redis.set(`auth:2fa:${challengeId}`, JSON.stringify({
            userId: user.id,
            username: user.username,
            email: user.email,
            otp,
        }), "EX", OTP_TTL_SEC);
        await this.emailService.send2FACode(user.email, user.username, otp);
        return {
            requires2FA: true,
            challengeId,
            message: "A 6-digit 2FA verification code has been sent to your email.",
        };
    }
    async verify2FA(input) {
        const key = `auth:2fa:${input.challengeId}`;
        const raw = await this.redis.get(key);
        if (!raw) {
            throw new AppError("UNAUTHORIZED", "2FA challenge expired or invalid");
        }
        const record = JSON.parse(raw);
        if (record.otp !== input.otp.trim()) {
            throw new AppError("UNAUTHORIZED", "Invalid 2FA verification code");
        }
        await this.redis.del(key);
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
//# sourceMappingURL=AuthService.js.map