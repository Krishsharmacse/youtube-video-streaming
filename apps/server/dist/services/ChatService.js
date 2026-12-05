import { randomUUID } from "node:crypto";
export class ChatService {
    roomManager;
    queues;
    batchBuffers = new Map();
    constructor(roomManager, queues) {
        this.roomManager = roomManager;
        this.queues = queues;
    }
    async sendMessage(input) {
        const room = await this.roomManager.loadRoom(input.roomId);
        const participant = room.requireParticipant(input.userId);
        const sanitizedBody = input.body.replace(/\s+/g, " ").trim().slice(0, 500);
        const message = {
            id: randomUUID(),
            roomId: input.roomId,
            userId: participant.userId,
            username: participant.username,
            body: sanitizedBody,
            createdAtIso: new Date().toISOString(),
        };
        const buffer = this.batchBuffers.get(input.roomId) ?? [];
        buffer.push({
            id: message.id,
            userId: message.userId,
            username: message.username,
            body: message.body,
            createdAtIso: message.createdAtIso,
        });
        if (buffer.length >= 10) {
            this.batchBuffers.set(input.roomId, []);
            await this.queues.enqueueChatBatch({
                type: "PERSIST_CHAT_BATCH",
                roomId: input.roomId,
                messages: buffer,
            });
        }
        else {
            this.batchBuffers.set(input.roomId, buffer);
            // Flush small batches immediately if buffer size is 1 to keep persistence simple and reliable
            if (buffer.length === 1) {
                setTimeout(() => {
                    void this.flushRoomBuffer(input.roomId);
                }, 1500).unref();
            }
        }
        return message;
    }
    async flushRoomBuffer(roomId) {
        const buffer = this.batchBuffers.get(roomId);
        if (!buffer || buffer.length === 0)
            return;
        this.batchBuffers.set(roomId, []);
        await this.queues.enqueueChatBatch({
            type: "PERSIST_CHAT_BATCH",
            roomId,
            messages: buffer,
        });
    }
}
//# sourceMappingURL=ChatService.js.map