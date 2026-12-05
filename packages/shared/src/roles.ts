import { z } from "zod";

export const RoomRoleSchema = z.enum(["HOST", "MODERATOR", "PARTICIPANT", "VIEWER"]);
export type RoomRole = z.infer<typeof RoomRoleSchema>;

export const AssignableRoleSchema = z.enum(["MODERATOR", "PARTICIPANT", "VIEWER"]);
export type AssignableRole = z.infer<typeof AssignableRoleSchema>;

export const PlayStatusSchema = z.enum(["PLAYING", "PAUSED", "BUFFERING", "ENDED"]);
export type PlayStatus = z.infer<typeof PlayStatusSchema>;

export const ParticipantStatusSchema = z.enum(["ACTIVE", "LEFT", "REMOVED"]);
export type ParticipantStatus = z.infer<typeof ParticipantStatusSchema>;

export const RequestActionTypeSchema = z.enum(["PLAY", "PAUSE", "SEEK", "CHANGE_VIDEO"]);
export type RequestActionType = z.infer<typeof RequestActionTypeSchema>;

export const RequestStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
]);
export type RequestStatus = z.infer<typeof RequestStatusSchema>;

export const RequestDecisionSchema = z.enum(["APPROVED", "REJECTED"]);
export type RequestDecision = z.infer<typeof RequestDecisionSchema>;

export function canControlPlayback(role: RoomRole): boolean {
  return role === "HOST" || role === "MODERATOR";
}

export function canReviewRequests(role: RoomRole): boolean {
  return role === "HOST" || role === "MODERATOR";
}

export function canManageRoles(role: RoomRole): boolean {
  return role === "HOST";
}

export function canRemoveParticipants(role: RoomRole): boolean {
  return role === "HOST";
}

export function canTransferHost(role: RoomRole): boolean {
  return role === "HOST";
}
