import { z } from "zod";
export const RoomRoleSchema = z.enum(["HOST", "MODERATOR", "PARTICIPANT", "VIEWER"]);
export const AssignableRoleSchema = z.enum(["MODERATOR", "PARTICIPANT", "VIEWER"]);
export const PlayStatusSchema = z.enum(["PLAYING", "PAUSED", "BUFFERING", "ENDED"]);
export const ParticipantStatusSchema = z.enum(["ACTIVE", "LEFT", "REMOVED"]);
export const RequestActionTypeSchema = z.enum(["PLAY", "PAUSE", "SEEK", "CHANGE_VIDEO"]);
export const RequestStatusSchema = z.enum([
    "PENDING",
    "APPROVED",
    "REJECTED",
    "EXPIRED",
    "CANCELLED",
]);
export const RequestDecisionSchema = z.enum(["APPROVED", "REJECTED"]);
export function canControlPlayback(role) {
    return role === "HOST" || role === "MODERATOR";
}
export function canReviewRequests(role) {
    return role === "HOST" || role === "MODERATOR";
}
export function canManageRoles(role) {
    return role === "HOST";
}
export function canRemoveParticipants(role) {
    return role === "HOST";
}
export function canTransferHost(role) {
    return role === "HOST";
}
//# sourceMappingURL=roles.js.map