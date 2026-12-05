import { type ApprovalLifecycleJob } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";
export declare function processApprovalExpiry(jobData: ApprovalLifecycleJob, redis: Redis, pg: Pool): Promise<boolean>;
export declare function createApprovalTimeoutWorker(connection: Redis, redis: Redis, pg: Pool): Worker<ApprovalLifecycleJob>;
//# sourceMappingURL=ApprovalTimeoutWorker.d.ts.map