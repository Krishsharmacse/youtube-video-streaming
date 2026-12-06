import { type PersistenceJob } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";
export declare function processPersistenceJob(jobData: PersistenceJob, redis: Redis, pg: Pool): Promise<void>;
export declare function createStatePersistenceWorker(connection: Redis, redis: Redis, pg: Pool): Worker<PersistenceJob>;
//# sourceMappingURL=StatePersistenceWorker.d.ts.map