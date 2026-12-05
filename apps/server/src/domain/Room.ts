import type {
  AssignableRole,
  ChangeRequestDTO,
  RoomRole,
  RoomSnapshotDTO,
} from "@watchparty/shared";
import { AppError } from "./errors.js";
import { Participant } from "./Participant.js";
import { PlaybackState } from "./PlaybackState.js";

export interface RoomMetadata {
  id: string;
  roomCode: string;
  title: string;
  hostUserId: string;
  allowRequests: boolean;
  isActive: boolean;
  maxCapacity: number;
}

export class Room {
  public readonly id: string;
  public readonly roomCode: string;
  public title: string;
  public hostUserId: string;
  public allowRequests: boolean;
  public isActive: boolean;
  public maxCapacity: number;
  public playback: PlaybackState;
  private readonly participants: Map<string, Participant>;
  private readonly pendingRequests: Map<string, ChangeRequestDTO>;

  constructor(
    meta: RoomMetadata,
    playback?: PlaybackState,
    participants?: Participant[],
    pendingRequests?: ChangeRequestDTO[],
  ) {
    this.id = meta.id;
    this.roomCode = meta.roomCode;
    this.title = meta.title;
    this.hostUserId = meta.hostUserId;
    this.allowRequests = meta.allowRequests;
    this.isActive = meta.isActive;
    this.maxCapacity = meta.maxCapacity;
    this.playback = playback ?? new PlaybackState({ updatedBy: meta.hostUserId });
    this.participants = new Map(participants?.map((p) => [p.userId, p]) ?? []);
    this.pendingRequests = new Map(pendingRequests?.map((r) => [r.requestId, r]) ?? []);
  }

  public getParticipant(userId: string): Participant | undefined {
    return this.participants.get(userId);
  }

  public requireParticipant(userId: string): Participant {
    const p = this.participants.get(userId);
    if (!p) {
      throw new AppError("UNAUTHORIZED", "User is not an active member of this room");
    }
    return p;
  }

  public addOrReconnectParticipant(participant: Participant): void {
    const existing = this.participants.get(participant.userId);
    if (!existing && this.participants.size >= this.maxCapacity) {
      throw new AppError("ROOM_FULL", "Room has reached maximum capacity");
    }
    if (existing) {
      // Preserve authoritative role on reconnect (e.g., HOST or MODERATOR)
      participant.role = existing.role;
    }
    if (participant.userId === this.hostUserId) {
      participant.role = "HOST";
    }
    this.participants.set(participant.userId, participant);
  }

  public removeParticipant(userId: string): Participant | undefined {
    const existing = this.participants.get(userId);
    this.participants.delete(userId);
    return existing;
  }

  public markOffline(userId: string): Participant | undefined {
    const existing = this.participants.get(userId);
    if (existing) {
      existing.online = false;
    }
    return existing;
  }

  public assignRole(actorId: string, targetUserId: string, newRole: AssignableRole): Participant {
    const actor = this.requireParticipant(actorId);
    if (!actor.canManageRoles()) {
      throw new AppError("FORBIDDEN", "Only the Host can assign roles");
    }
    if (targetUserId === this.hostUserId) {
      throw new AppError("CONFLICT", "Cannot change the Host role via assign_role; use transfer_host");
    }
    const target = this.participants.get(targetUserId);
    if (!target) {
      throw new AppError("NOT_FOUND", "Target participant not found in room");
    }
    target.role = newRole;
    return target;
  }

  public transferHost(actorId: string, targetUserId: string): {
    previousHost: Participant;
    newHost: Participant;
  } {
    const actor = this.requireParticipant(actorId);
    const target = this.participants.get(targetUserId);
    if (!target) {
      throw new AppError("NOT_FOUND", "Target participant not found in room");
    }
    if (!actor.canTransferHostTo(target)) {
      throw new AppError("FORBIDDEN", "Only an active Host can transfer host to an online participant");
    }

    actor.role = "MODERATOR";
    target.role = "HOST";
    this.hostUserId = target.userId;
    return { previousHost: actor, newHost: target };
  }

  public selectAutoHostCandidate(): Participant | undefined {
    const online = Array.from(this.participants.values()).filter(
      (p) => p.online && p.userId !== this.hostUserId,
    );
    if (online.length === 0) return undefined;
    // Prefer longest-tenured Moderator, otherwise longest-tenured Participant
    const rank = (role: RoomRole): number => {
      if (role === "MODERATOR") return 0;
      if (role === "PARTICIPANT") return 1;
      return 2;
    };
    online.sort((a, b) => rank(a.role) - rank(b.role) || a.joinedAtMs - b.joinedAtMs);
    return online[0];
  }

  public listParticipants(): Participant[] {
    return Array.from(this.participants.values()).sort((a, b) => a.joinedAtMs - b.joinedAtMs);
  }

  public getOnlineCount(): number {
    let count = 0;
    for (const p of this.participants.values()) {
      if (p.online) count += 1;
    }
    return count;
  }

  public getSnapshot(selfUserId: string): RoomSnapshotDTO {
    const self = this.requireParticipant(selfUserId);
    return {
      roomId: this.id,
      roomCode: this.roomCode,
      title: this.title,
      hostUserId: this.hostUserId,
      allowRequests: this.allowRequests,
      selfUserId: self.userId,
      selfRole: self.role,
      playback: this.playback.toDTO(),
      participants: this.listParticipants().map((p) => p.toDTO()),
      pendingRequests: Array.from(this.pendingRequests.values()),
    };
  }
}
