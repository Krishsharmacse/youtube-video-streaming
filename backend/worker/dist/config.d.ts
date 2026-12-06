import { z } from "zod";
declare const WorkerEnvSchema: z.ZodObject<{
    NODE_ENV: z.ZodDefault<z.ZodEnum<["development", "test", "production"]>>;
    DATABASE_URL: z.ZodDefault<z.ZodString>;
    REDIS_URL: z.ZodDefault<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    NODE_ENV: "development" | "test" | "production";
    DATABASE_URL: string;
    REDIS_URL: string;
}, {
    NODE_ENV?: "development" | "test" | "production" | undefined;
    DATABASE_URL?: string | undefined;
    REDIS_URL?: string | undefined;
}>;
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;
export declare function loadWorkerEnv(): WorkerEnv;
export {};
//# sourceMappingURL=config.d.ts.map