import { z } from "zod";
import { PlayStatusSchema, RequestActionTypeSchema, RequestStatusSchema, RoomRole } from "./roles.js";
/** Standard 11-char YouTube video ID validator */
export declare const YouTubeVideoIdSchema: z.ZodString;
export declare const RoomIdSchema: z.ZodString;
export declare const UserIdSchema: z.ZodString;
export declare const UsernameSchema: z.ZodString;
export declare function extractYouTubeVideoId(input: string): string | null;
export declare const JoinRoomPayloadSchema: z.ZodObject<{
    roomCode: z.ZodString;
    username: z.ZodString;
}, z.core.$strip>;
export declare const LeaveRoomPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
}, z.core.$strip>;
export declare const PlayPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    time: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const PausePayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    time: z.ZodNumber;
}, z.core.$strip>;
export declare const SeekPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    time: z.ZodNumber;
}, z.core.$strip>;
export declare const SetSpeedPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    rate: z.ZodNumber;
}, z.core.$strip>;
export declare const ChangeVideoPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    videoId: z.ZodString;
}, z.core.$strip>;
export declare const AssignRolePayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    userId: z.ZodString;
    role: z.ZodEnum<{
        MODERATOR: "MODERATOR";
        PARTICIPANT: "PARTICIPANT";
        VIEWER: "VIEWER";
    }>;
}, z.core.$strip>;
export declare const RemoveParticipantPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    userId: z.ZodString;
}, z.core.$strip>;
export declare const TransferHostPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    targetUserId: z.ZodString;
}, z.core.$strip>;
export declare const RequestChangePayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    actionType: z.ZodEnum<{
        PLAY: "PLAY";
        PAUSE: "PAUSE";
        SEEK: "SEEK";
        CHANGE_VIDEO: "CHANGE_VIDEO";
    }>;
    payload: z.ZodObject<{
        time: z.ZodOptional<z.ZodNumber>;
        videoId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>;
}, z.core.$strip>;
export declare const ReviewRequestPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    requestId: z.ZodString;
    decision: z.ZodEnum<{
        APPROVED: "APPROVED";
        REJECTED: "REJECTED";
    }>;
}, z.core.$strip>;
export declare const ChatMessagePayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    body: z.ZodString;
}, z.core.$strip>;
export declare const ReactionPayloadSchema: z.ZodObject<{
    roomId: z.ZodString;
    emoji: z.ZodString;
}, z.core.$strip>;
export declare const PingSyncPayloadSchema: z.ZodObject<{
    clientSendMs: z.ZodNumber;
}, z.core.$strip>;
export interface ParticipantDTO {
    userId: string;
    username: string;
    role: RoomRole;
    online: boolean;
    joinedAtMs: number;
}
export interface PlaybackStateDTO {
    videoId: string;
    playState: z.infer<typeof PlayStatusSchema>;
    baseTimeSec: number;
    playbackRate: number;
    serverTimestampMs: number;
    version: number;
    updatedBy: string;
}
export interface RoomSnapshotDTO {
    roomId: string;
    roomCode: string;
    title: string;
    hostUserId: string;
    allowRequests: boolean;
    selfUserId: string;
    selfRole: RoomRole;
    playback: PlaybackStateDTO;
    participants: ParticipantDTO[];
    pendingRequests: ChangeRequestDTO[];
}
export interface ChangeRequestDTO {
    requestId: string;
    roomId: string;
    requesterId: string;
    username: string;
    actionType: z.infer<typeof RequestActionTypeSchema>;
    payload: {
        time?: number;
        videoId?: string;
    };
    status: z.infer<typeof RequestStatusSchema>;
    createdAtMs: number;
    expiresAtMs: number;
}
export interface ChatMessageDTO {
    id: string;
    roomId: string;
    userId: string;
    username: string;
    body: string;
    createdAtIso: string;
}
export interface AckError {
    code: "VALIDATION_ERROR" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "BANNED" | "ROOM_FULL" | "RATE_LIMITED" | "CONFLICT" | "INTERNAL_ERROR";
    message: string;
}
export type AckResponse<T = unknown> = {
    ok: true;
    data?: T;
} | {
    ok: false;
    error: AckError;
};
export declare const WS_EVENTS: {
    readonly JOIN_ROOM: "join_room";
    readonly LEAVE_ROOM: "leave_room";
    readonly PLAY: "play";
    readonly PAUSE: "pause";
    readonly SEEK: "seek";
    readonly SET_SPEED: "set_speed";
    readonly CHANGE_VIDEO: "change_video";
    readonly ASSIGN_ROLE: "assign_role";
    readonly REMOVE_PARTICIPANT: "remove_participant";
    readonly TRANSFER_HOST: "transfer_host";
    readonly REQUEST_CHANGE: "request_change";
    readonly REVIEW_REQUEST: "review_request";
    readonly CHAT_MESSAGE: "chat_message";
    readonly REACTION: "reaction";
    readonly PING_SYNC: "ping_sync";
    readonly SYNC_STATE: "sync_state";
    readonly USER_JOINED: "user_joined";
    readonly USER_LEFT: "user_left";
    readonly ROLE_ASSIGNED: "role_assigned";
    readonly PARTICIPANT_REMOVED: "participant_removed";
    readonly HOST_TRANSFERRED: "host_transferred";
    readonly KICKED: "kicked";
    readonly CHANGE_REQUESTED: "change_requested";
    readonly REQUEST_REVIEWED: "request_reviewed";
    readonly CHAT_MESSAGE_RECEIVED: "chat_message_received";
    readonly REACTION_RECEIVED: "reaction_received";
    readonly ROOM_CLOSED: "room_closed";
    readonly PONG_SYNC: "pong_sync";
    readonly ERROR_EVENT: "error_event";
};
//# sourceMappingURL=events.d.ts.map