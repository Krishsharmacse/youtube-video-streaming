import { type QueueName } from "@watchparty/shared";
import { type Worker } from "bullmq";
import type { Redis } from "ioredis";
export declare class DeadLetterRouter {
    private readonly dlq;
    constructor(connection: Redis);
    attachToWorker<T>(queueName: QueueName, worker: Worker<T>): void;
    close(): Promise<void>;
}
//# sourceMappingURL=DeadLetterRouter.d.ts.map