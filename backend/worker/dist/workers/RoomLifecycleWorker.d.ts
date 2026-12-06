import { type RoomLifecycleJob } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";
export declare function processRoomLifecycleJob(jobData: RoomLifecycleJob, redis: Redis, pg: Pool): Promise<void>;
export declare function createRoomLifecycleWorker(connection: Redis, redis: Redis, pg: Pool): Worker<RoomLifecycleJob>;
//# sourceMappingURL=RoomLifecycleWorker.d.ts.map