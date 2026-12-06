import { canControlPlayback, canManageRoles, canRemoveParticipants, canReviewRequests, canTransferHost } from "@watchparty/shared";
import { AppError } from "../domain/errors.js";
export class AccessControlService {
    queues;
    constructor(queues) {
        this.queues = queues;
    }
    async assertPlaybackControl(roomId, actor) {
        if (!canControlPlayback(actor.role)) {
            await this.recordDenied(roomId, actor.userId, "PLAYBACK_CONTROL", actor.role);
            throw new AppError("FORBIDDEN", "Participants and Viewers cannot control playback directly; submit a change request instead");
        }
    }
    async assertReviewRequests(roomId, actor) {
        if (!canReviewRequests(actor.role)) {
            await this.recordDenied(roomId, actor.userId, "REVIEW_REQUEST", actor.role);
            throw new AppError("FORBIDDEN", "Only Host or Moderator can approve or reject requests");
        }
    }
    async assertManageRoles(roomId, actor) {
        if (!canManageRoles(actor.role)) {
            await this.recordDenied(roomId, actor.userId, "ASSIGN_ROLE", actor.role);
            throw new AppError("FORBIDDEN", "Only the Host can assign participant roles");
        }
    }
    async assertRemoveParticipant(roomId, actor, target) {
        if (!canRemoveParticipants(actor.role)) {
            await this.recordDenied(roomId, actor.userId, "REMOVE_PARTICIPANT", actor.role);
            throw new AppError("FORBIDDEN", "Only the Host can remove participants");
        }
        if (target.userId === actor.userId || target.role === "HOST") {
            throw new AppError("CONFLICT", "Cannot remove the room Host");
        }
    }
    async assertTransferHost(roomId, actor, target) {
        if (!canTransferHost(actor.role)) {
            await this.recordDenied(roomId, actor.userId, "TRANSFER_HOST", actor.role);
            throw new AppError("FORBIDDEN", "Only the Host can transfer host ownership");
        }
        if (target.userId === actor.userId) {
            throw new AppError("CONFLICT", "Target user is already the Host");
        }
        if (!target.online) {
            throw new AppError("CONFLICT", "Cannot transfer host to an offline participant");
        }
    }
    async recordDenied(roomId, actorUserId, attemptedAction, role) {
        await this.queues.enqueueAuditEvent({
            roomId,
            actorUserId,
            targetUserId: null,
            action: "PERMISSION_DENIED",
            metadata: { attemptedAction, role },
        });
    }
}
//# sourceMappingURL=AccessControlService.js.map