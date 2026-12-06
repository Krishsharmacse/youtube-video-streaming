import { QUEUE_NAMES } from "@watchparty/shared";
import { Redis } from "ioredis";
import { Pool } from "pg";
import { loadWorkerEnv } from "./config.js";
import { DeadLetterRouter } from "./DeadLetterRouter.js";
import { createApprovalTimeoutWorker } from "./workers/ApprovalTimeoutWorker.js";
import { createAuditLogWorker } from "./workers/AuditLogWorker.js";
import { createRoomLifecycleWorker } from "./workers/RoomLifecycleWorker.js";
import { createStatePersistenceWorker } from "./workers/StatePersistenceWorker.js";

async function main(): Promise<void> {
  const env = loadWorkerEnv();
  const needsSsl =
    env.DATABASE_URL.includes("sslmode=require") || env.DATABASE_URL.includes("supabase.com");
  let finalDbUrl = env.DATABASE_URL;
  let ssl: { rejectUnauthorized: boolean } | undefined;
  if (needsSsl) {
    const url = new URL(env.DATABASE_URL);
    url.searchParams.delete("sslmode");
    finalDbUrl = url.toString();
    ssl = { rejectUnauthorized: false };
  }
  const pg = new Pool({
    connectionString: finalDbUrl,
    ssl,
    max: 15,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const bullConnection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
  const appRedis = bullConnection.duplicate();

  const dlqRouter = new DeadLetterRouter(bullConnection);

  const persistenceWorker = createStatePersistenceWorker(bullConnection, appRedis, pg);
  const approvalWorker = createApprovalTimeoutWorker(bullConnection, appRedis, pg);
  const lifecycleWorker = createRoomLifecycleWorker(bullConnection, appRedis, pg);
  const auditWorker = createAuditLogWorker(bullConnection, pg);

  dlqRouter.attachToWorker(QUEUE_NAMES.ROOM_PERSISTENCE, persistenceWorker);
  dlqRouter.attachToWorker(QUEUE_NAMES.APPROVAL_LIFECYCLE, approvalWorker);
  dlqRouter.attachToWorker(QUEUE_NAMES.ROOM_LIFECYCLE, lifecycleWorker);
  dlqRouter.attachToWorker(QUEUE_NAMES.AUDIT_EVENTS, auditWorker);

  console.log("[worker] BullMQ workers started (persistence, approval, lifecycle, audit)");

  const shutdown = async (signal: string) => {
    console.log(`[worker] received ${signal}, closing workers...`);
    await Promise.allSettled([
      persistenceWorker.close(),
      approvalWorker.close(),
      lifecycleWorker.close(),
      auditWorker.close(),
    ]);
    await dlqRouter.close();
    await Promise.allSettled([bullConnection.quit(), appRedis.quit()]);
    await pg.end();
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("[worker] fatal startup error:", err);
  process.exit(1);
});
