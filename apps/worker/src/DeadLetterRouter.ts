import { type DeadLetterJob, QUEUE_NAMES, type QueueName } from "@watchparty/shared";
import { type Job, Queue, type Worker } from "bullmq";
import type { Redis } from "ioredis";

export class DeadLetterRouter {
  private readonly dlq: Queue<DeadLetterJob>;

  constructor(connection: Redis) {
    this.dlq = new Queue<DeadLetterJob>(QUEUE_NAMES.DEAD_LETTER, {
      connection,
      defaultJobOptions: {
        removeOnComplete: false,
        removeOnFail: false,
      },
    });
  }

  public attachToWorker<T>(queueName: QueueName, worker: Worker<T>): void {
    worker.on("failed", async (job: Job<T> | undefined, error: Error) => {
      if (!job) return;
      const maxAttempts = job.opts.attempts ?? 1;
      if (job.attemptsMade < maxAttempts) return;

      await this.dlq.add("DEAD_LETTER", {
        sourceQueue: queueName,
        jobName: job.name,
        jobId: job.id,
        payload: job.data,
        errorMessage: error.message,
        stack: error.stack,
        failedAtIso: new Date().toISOString(),
      });
      console.error(
        `[dlq] moved exhausted job ${job.id} from ${queueName}: ${error.message}`,
      );
    });
  }

  public async close(): Promise<void> {
    await this.dlq.close();
  }
}
