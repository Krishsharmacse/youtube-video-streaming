import { z } from "zod";
export declare const RoomRoleSchema: z.ZodEnum<{
    HOST: "HOST";
    MODERATOR: "MODERATOR";
    PARTICIPANT: "PARTICIPANT";
    VIEWER: "VIEWER";
}>;
export type RoomRole = z.infer<typeof RoomRoleSchema>;
export declare const AssignableRoleSchema: z.ZodEnum<{
    MODERATOR: "MODERATOR";
    PARTICIPANT: "PARTICIPANT";
    VIEWER: "VIEWER";
}>;
export type AssignableRole = z.infer<typeof AssignableRoleSchema>;
export declare const PlayStatusSchema: z.ZodEnum<{
    PLAYING: "PLAYING";
    PAUSED: "PAUSED";
    BUFFERING: "BUFFERING";
    ENDED: "ENDED";
}>;
export type PlayStatus = z.infer<typeof PlayStatusSchema>;
export declare const ParticipantStatusSchema: z.ZodEnum<{
    ACTIVE: "ACTIVE";
    LEFT: "LEFT";
    REMOVED: "REMOVED";
}>;
export type ParticipantStatus = z.infer<typeof ParticipantStatusSchema>;
export declare const RequestActionTypeSchema: z.ZodEnum<{
    PLAY: "PLAY";
    PAUSE: "PAUSE";
    SEEK: "SEEK";
    CHANGE_VIDEO: "CHANGE_VIDEO";
}>;
export type RequestActionType = z.infer<typeof RequestActionTypeSchema>;
export declare const RequestStatusSchema: z.ZodEnum<{
    PENDING: "PENDING";
    APPROVED: "APPROVED";
    REJECTED: "REJECTED";
    EXPIRED: "EXPIRED";
    CANCELLED: "CANCELLED";
}>;
export type RequestStatus = z.infer<typeof RequestStatusSchema>;
export declare const RequestDecisionSchema: z.ZodEnum<{
    APPROVED: "APPROVED";
    REJECTED: "REJECTED";
}>;
export type RequestDecision = z.infer<typeof RequestDecisionSchema>;
export declare function canControlPlayback(role: RoomRole): boolean;
export declare function canReviewRequests(role: RoomRole): boolean;
export declare function canManageRoles(role: RoomRole): boolean;
export declare function canRemoveParticipants(role: RoomRole): boolean;
export declare function canTransferHost(role: RoomRole): boolean;
//# sourceMappingURL=roles.d.ts.map