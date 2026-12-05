import { z } from "zod";
declare const WorkerEnvSchema: z.ZodObject<{
    NODE_ENV: z.ZodDefault<z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>>;
    DATABASE_URL: z.ZodDefault<z.ZodString>;
    REDIS_URL: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;
export declare function loadWorkerEnv(): WorkerEnv;
export {};
//# sourceMappingURL=config.d.ts.map