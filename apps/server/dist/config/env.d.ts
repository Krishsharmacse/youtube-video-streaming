import { z } from "zod";
declare const EnvSchema: z.ZodObject<{
    NODE_ENV: z.ZodDefault<z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>>;
    PORT: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    CORS_ORIGIN: z.ZodDefault<z.ZodString>;
    JWT_SECRET: z.ZodDefault<z.ZodString>;
    DATABASE_URL: z.ZodDefault<z.ZodString>;
    REDIS_URL: z.ZodDefault<z.ZodString>;
    PERSIST_DEBOUNCE_MS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    APPROVAL_TTL_MS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    HOST_RECONNECT_GRACE_MS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    IDLE_ROOM_TTL_MS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    RATE_LIMIT_MAX_EVENTS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    RATE_LIMIT_WINDOW_SEC: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    SMTP_HOST: z.ZodOptional<z.ZodString>;
    SMTP_PORT: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    SMTP_USER: z.ZodOptional<z.ZodString>;
    SMTP_PASS: z.ZodOptional<z.ZodString>;
    SMTP_FROM: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export type ServerEnv = z.infer<typeof EnvSchema>;
export declare function loadEnv(): ServerEnv;
export {};
//# sourceMappingURL=env.d.ts.map