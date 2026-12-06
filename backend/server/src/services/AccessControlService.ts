import { type RoomRole, canControlPlayback, canManageRoles, canRemoveParticipants, canReviewRequests, canTransferHost } from "@watchparty/shared";
import { AppError } from "../domain/errors.js";
import type { Participant } from "../domain/Participant.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";

export class AccessControlService {
  constructor(private readonly queues: IQueueProducer) {}

  public async assertPlaybackControl(roomId: string, actor: Participant): Promise<void> {
    if (!canControlPlayback(actor.role)) {
      await this.recordDenied(roomId, actor.userId, "PLAYBACK_CONTROL", actor.role);
      throw new AppError(
        "FORBIDDEN",
        "Participants and Viewers cannot control playback directly; submit a change request instead",
      );
    }
  }

  public async assertReviewRequests(roomId: string, actor: Participant): Promise<void> {
    if (!canReviewRequests(actor.role)) {
      await this.recordDenied(roomId, actor.userId, "REVIEW_REQUEST", actor.role);
      throw new AppError("FORBIDDEN", "Only Host or Moderator can approve or reject requests");
    }
  }

  public async assertManageRoles(roomId: string, actor: Participant): Promise<void> {
    if (!canManageRoles(actor.role)) {
      await this.recordDenied(roomId, actor.userId, "ASSIGN_ROLE", actor.role);
      throw new AppError("FORBIDDEN", "Only the Host can assign participant roles");
    }
  }

  public async assertRemoveParticipant(
    roomId: string,
    actor: Participant,
    target: Participant,
  ): Promise<void> {
    if (!canRemoveParticipants(actor.role)) {
      await this.recordDenied(roomId, actor.userId, "REMOVE_PARTICIPANT", actor.role);
      throw new AppError("FORBIDDEN", "Only the Host can remove participants");
    }
    if (target.userId === actor.userId || target.role === "HOST") {
      throw new AppError("CONFLICT", "Cannot remove the room Host");
    }
  }

  public async assertTransferHost(
    roomId: string,
    actor: Participant,
    target: Participant,
  ): Promise<void> {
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

  private async recordDenied(
    roomId: string,
    actorUserId: string,
    attemptedAction: string,
    role: RoomRole,
  ): Promise<void> {
    await this.queues.enqueueAuditEvent({
      roomId,
      actorUserId,
      targetUserId: null,
      action: "PERMISSION_DENIED",
      metadata: { attemptedAction, role },
    });
  }
}
