import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  JWT_SECRET: z.string().min(16).default("dev-watchparty-secret-change-in-production"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@localhost:5432/watchparty"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  PERSIST_DEBOUNCE_MS: z.coerce.number().int().min(100).default(2000),
  APPROVAL_TTL_MS: z.coerce.number().int().min(5000).default(60000),
  HOST_RECONNECT_GRACE_MS: z.coerce.number().int().min(5000).default(120000),
  IDLE_ROOM_TTL_MS: z.coerce.number().int().min(10000).default(1800000),
  RATE_LIMIT_MAX_EVENTS: z.coerce.number().int().positive().default(15),
  RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(5),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default("WatchParty <noreply@watchparty.local>"),
});

export type ServerEnv = z.infer<typeof EnvSchema>;

export function loadEnv(): ServerEnv {
  const parsed = EnvSchema.parse(process.env);
  return {
    ...parsed,
    SMTP_PASS: parsed.SMTP_PASS || parsed.SMTP_PASSWORD,
  };
}
