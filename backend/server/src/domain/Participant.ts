import {
  type ParticipantDTO,
  type RoomRole,
  canControlPlayback,
  canManageRoles,
  canRemoveParticipants,
  canReviewRequests,
  canTransferHost,
} from "@watchparty/shared";

export interface ParticipantRecord {
  userId: string;
  username: string;
  role: RoomRole;
  socketId: string;
  joinedAtMs: number;
  online: boolean;
}

export class Participant {
  public readonly userId: string;
  public username: string;
  public role: RoomRole;
  public socketId: string;
  public readonly joinedAtMs: number;
  public online: boolean;

  constructor(record: ParticipantRecord) {
    this.userId = record.userId;
    this.username = record.username;
    this.role = record.role;
    this.socketId = record.socketId;
    this.joinedAtMs = record.joinedAtMs;
    this.online = record.online;
  }

  public canControlPlayback(): boolean {
    return canControlPlayback(this.role);
  }

  public canReviewRequests(): boolean {
    return canReviewRequests(this.role);
  }

  public canManageRoles(): boolean {
    return canManageRoles(this.role);
  }

  public canRemoveUser(target: Participant): boolean {
    if (!canRemoveParticipants(this.role)) return false;
    if (target.userId === this.userId) return false;
    return target.role !== "HOST";
  }

  public canTransferHostTo(target: Participant): boolean {
    return canTransferHost(this.role) && target.userId !== this.userId && target.online;
  }

  public toDTO(): ParticipantDTO {
    return {
      userId: this.userId,
      username: this.username,
      role: this.role,
      online: this.online,
      joinedAtMs: this.joinedAtMs,
    };
  }

  public toJSON(): ParticipantRecord {
    return {
      userId: this.userId,
      username: this.username,
      role: this.role,
      socketId: this.socketId,
      joinedAtMs: this.joinedAtMs,
      online: this.online,
    };
  }

  public static fromJSON(raw: string): Participant {
    const parsed = JSON.parse(raw) as ParticipantRecord;
    return new Participant(parsed);
  }
}
