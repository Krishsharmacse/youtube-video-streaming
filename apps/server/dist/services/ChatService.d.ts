import type { ChatMessageDTO } from "@watchparty/shared";
import type { RoomManager } from "../domain/RoomManager.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
export declare class ChatService {
    private readonly roomManager;
    private readonly queues;
    private readonly batchBuffers;
    constructor(roomManager: RoomManager, queues: IQueueProducer);
    sendMessage(input: {
        roomId: string;
        userId: string;
        body: string;
    }): Promise<ChatMessageDTO>;
    flushRoomBuffer(roomId: string): Promise<void>;
}
//# sourceMappingURL=ChatService.d.ts.map