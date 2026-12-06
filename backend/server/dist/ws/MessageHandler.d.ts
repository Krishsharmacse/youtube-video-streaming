import type { Redis } from "ioredis";
import type { Server, Socket } from "socket.io";
import type { ApprovalService } from "../services/ApprovalService.js";
import type { ChatService } from "../services/ChatService.js";
import type { PlaybackSyncService } from "../services/PlaybackSyncService.js";
import type { RoomService } from "../services/RoomService.js";
import type { RateLimiter } from "./RateLimiter.js";
export interface AuthenticatedSocketData {
    userId: string;
    username: string;
    currentRoomId?: string;
}
export type WatchPartySocket = Socket<Record<string, (...args: any[]) => void>, Record<string, (...args: any[]) => void>, Record<string, never>, AuthenticatedSocketData>;
export declare class MessageHandler {
    private readonly io;
    private readonly redis;
    private readonly roomService;
    private readonly playbackSync;
    private readonly approvalService;
    private readonly chatService;
    private readonly rateLimiter;
    constructor(io: Server, redis: Redis, roomService: RoomService, playbackSync: PlaybackSyncService, approvalService: ApprovalService, chatService: ChatService, rateLimiter: RateLimiter);
    registerSocket(socket: WatchPartySocket): void;
    private handleJoinRoom;
    private handleLeaveRoom;
    private handlePlay;
    private handlePause;
    private handleSeek;
    private handleChangeVideo;
    private handleAssignRole;
    private handleRemoveParticipant;
    private handleTransferHost;
    private handleRequestChange;
    private handleReviewRequest;
    private handleChatMessage;
    private handleReaction;
    private handlePingSync;
    private handleDisconnect;
    private leaveCurrentRoom;
    private parse;
    private guard;
}
//# sourceMappingURL=MessageHandler.d.ts.map