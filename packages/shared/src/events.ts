import { z } from "zod";
import {
  AssignableRoleSchema,
  PlayStatusSchema,
  RequestActionTypeSchema,
  RequestDecisionSchema,
  RequestStatusSchema,
  RoomRole,
} from "./roles.js";

/** Standard 11-char YouTube video ID validator */
export const YouTubeVideoIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{11}$/, "Invalid YouTube video ID (expected 11 characters)");

export const RoomIdSchema = z.string().uuid("Invalid roomId");
export const UserIdSchema = z.string().uuid("Invalid userId");
export const UsernameSchema = z.string().trim().min(1).max(40);

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed);
    if (url.hostname === "youtu.be") {
      const id = url.pathname.slice(1).split("/")[0] ?? "";
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.endsWith("youtube.com")) {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
      if (embedIdx !== -1) {
        const id = parts[embedIdx + 1] ?? "";
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

// ---------- Client -> Server Schemas ----------

export const JoinRoomPayloadSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  username: UsernameSchema,
});

export const LeaveRoomPayloadSchema = z.object({
  roomId: RoomIdSchema,
});

export const PlayPayloadSchema = z.object({
  roomId: RoomIdSchema,
  time: z.number().min(0).max(86400).optional(),
});

export const PausePayloadSchema = z.object({
  roomId: RoomIdSchema,
  time: z.number().min(0).max(86400),
});

export const SeekPayloadSchema = z.object({
  roomId: RoomIdSchema,
  time: z.number().min(0).max(86400),
});

export const SetSpeedPayloadSchema = z.object({
  roomId: RoomIdSchema,
  rate: z.number().min(0.25).max(2),
});

export const ChangeVideoPayloadSchema = z.object({
  roomId: RoomIdSchema,
  videoId: z.string().trim().min(1),
});

export const AssignRolePayloadSchema = z.object({
  roomId: RoomIdSchema,
  userId: UserIdSchema,
  role: AssignableRoleSchema,
});

export const RemoveParticipantPayloadSchema = z.object({
  roomId: RoomIdSchema,
  userId: UserIdSchema,
});

export const TransferHostPayloadSchema = z.object({
  roomId: RoomIdSchema,
  targetUserId: UserIdSchema,
});

export const RequestChangePayloadSchema = z.object({
  roomId: RoomIdSchema,
  actionType: RequestActionTypeSchema,
  payload: z.object({
    time: z.number().min(0).max(86400).optional(),
    videoId: z.string().trim().optional(),
  }),
});

export const ReviewRequestPayloadSchema = z.object({
  roomId: RoomIdSchema,
  requestId: z.string().uuid(),
  decision: RequestDecisionSchema,
});

export const ChatMessagePayloadSchema = z.object({
  roomId: RoomIdSchema,
  body: z.string().trim().min(1).max(500),
});

export const ReactionPayloadSchema = z.object({
  roomId: RoomIdSchema,
  emoji: z.string().trim().min(1).max(16),
});

export const PingSyncPayloadSchema = z.object({
  clientSendMs: z.number().finite(),
});

// ---------- DTOs & Server -> Client Payloads ----------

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
  code:
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "BANNED"
    | "ROOM_FULL"
    | "RATE_LIMITED"
    | "CONFLICT"
    | "INTERNAL_ERROR";
  message: string;
}

export type AckResponse<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: AckError };

export const WS_EVENTS = {
  // Client -> Server
  JOIN_ROOM: "join_room",
  LEAVE_ROOM: "leave_room",
  PLAY: "play",
  PAUSE: "pause",
  SEEK: "seek",
  SET_SPEED: "set_speed",
  CHANGE_VIDEO: "change_video",
  ASSIGN_ROLE: "assign_role",
  REMOVE_PARTICIPANT: "remove_participant",
  TRANSFER_HOST: "transfer_host",
  REQUEST_CHANGE: "request_change",
  REVIEW_REQUEST: "review_request",
  CHAT_MESSAGE: "chat_message",
  REACTION: "reaction",
  PING_SYNC: "ping_sync",

  // Server -> Client
  SYNC_STATE: "sync_state",
  USER_JOINED: "user_joined",
  USER_LEFT: "user_left",
  ROLE_ASSIGNED: "role_assigned",
  PARTICIPANT_REMOVED: "participant_removed",
  HOST_TRANSFERRED: "host_transferred",
  KICKED: "kicked",
  CHANGE_REQUESTED: "change_requested",
  REQUEST_REVIEWED: "request_reviewed",
  CHAT_MESSAGE_RECEIVED: "chat_message_received",
  REACTION_RECEIVED: "reaction_received",
  ROOM_CLOSED: "room_closed",
  PONG_SYNC: "pong_sync",
  ERROR_EVENT: "error_event",
} as const;
