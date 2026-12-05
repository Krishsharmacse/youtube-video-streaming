import { type AuditEventJob } from "@watchparty/shared";
import { Worker } from "bullmq";
import type { Redis } from "ioredis";
import type { Pool } from "pg";
export declare function processAuditEvent(jobData: AuditEventJob, pg: Pool): Promise<void>;
export declare function createAuditLogWorker(connection: Redis, pg: Pool): Worker<AuditEventJob>;
//# sourceMappingURL=AuditLogWorker.d.ts.map