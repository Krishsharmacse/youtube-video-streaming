import { canControlPlayback, canManageRoles, canRemoveParticipants, canReviewRequests, canTransferHost, } from "@watchparty/shared";
export class Participant {
    userId;
    username;
    role;
    socketId;
    joinedAtMs;
    online;
    constructor(record) {
        this.userId = record.userId;
        this.username = record.username;
        this.role = record.role;
        this.socketId = record.socketId;
        this.joinedAtMs = record.joinedAtMs;
        this.online = record.online;
    }
    canControlPlayback() {
        return canControlPlayback(this.role);
    }
    canReviewRequests() {
        return canReviewRequests(this.role);
    }
    canManageRoles() {
        return canManageRoles(this.role);
    }
    canRemoveUser(target) {
        if (!canRemoveParticipants(this.role))
            return false;
        if (target.userId === this.userId)
            return false;
        return target.role !== "HOST";
    }
    canTransferHostTo(target) {
        return canTransferHost(this.role) && target.userId !== this.userId && target.online;
    }
    toDTO() {
        return {
            userId: this.userId,
            username: this.username,
            role: this.role,
            online: this.online,
            joinedAtMs: this.joinedAtMs,
        };
    }
    toJSON() {
        return {
            userId: this.userId,
            username: this.username,
            role: this.role,
            socketId: this.socketId,
            joinedAtMs: this.joinedAtMs,
            online: this.online,
        };
    }
    static fromJSON(raw) {
        const parsed = JSON.parse(raw);
        return new Participant(parsed);
    }
}
//# sourceMappingURL=Participant.js.map