import { type ParticipantDTO, type RoomRole } from "@watchparty/shared";
export interface ParticipantRecord {
    userId: string;
    username: string;
    role: RoomRole;
    socketId: string;
    joinedAtMs: number;
    online: boolean;
}
export declare class Participant {
    readonly userId: string;
    username: string;
    role: RoomRole;
    socketId: string;
    readonly joinedAtMs: number;
    online: boolean;
    constructor(record: ParticipantRecord);
    canControlPlayback(): boolean;
    canReviewRequests(): boolean;
    canManageRoles(): boolean;
    canRemoveUser(target: Participant): boolean;
    canTransferHostTo(target: Participant): boolean;
    toDTO(): ParticipantDTO;
    toJSON(): ParticipantRecord;
    static fromJSON(raw: string): Participant;
}
//# sourceMappingURL=Participant.d.ts.map