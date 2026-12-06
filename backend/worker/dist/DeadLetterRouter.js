import { QUEUE_NAMES } from "@watchparty/shared";
import { Queue } from "bullmq";
export class DeadLetterRouter {
    dlq;
    constructor(connection) {
        this.dlq = new Queue(QUEUE_NAMES.DEAD_LETTER, {
            connection,
            defaultJobOptions: {
                removeOnComplete: false,
                removeOnFail: false,
            },
        });
    }
    attachToWorker(queueName, worker) {
        worker.on("failed", async (job, error) => {
            if (!job)
                return;
            const maxAttempts = job.opts.attempts ?? 1;
            if (job.attemptsMade < maxAttempts)
                return;
            await this.dlq.add("DEAD_LETTER", {
                sourceQueue: queueName,
                jobName: job.name,
                jobId: job.id,
                payload: job.data,
                errorMessage: error.message,
                stack: error.stack,
                failedAtIso: new Date().toISOString(),
            });
            console.error(`[dlq] moved exhausted job ${job.id} from ${queueName}: ${error.message}`);
        });
    }
    async close() {
        await this.dlq.close();
    }
}
//# sourceMappingURL=DeadLetterRouter.js.map