import type { AssignableRole, ChangeRequestDTO, RoomSnapshotDTO } from "@watchparty/shared";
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
export declare class Room {
    readonly id: string;
    readonly roomCode: string;
    title: string;
    hostUserId: string;
    allowRequests: boolean;
    isActive: boolean;
    maxCapacity: number;
    playback: PlaybackState;
    private readonly participants;
    private readonly pendingRequests;
    constructor(meta: RoomMetadata, playback?: PlaybackState, participants?: Participant[], pendingRequests?: ChangeRequestDTO[]);
    getParticipant(userId: string): Participant | undefined;
    requireParticipant(userId: string): Participant;
    addOrReconnectParticipant(participant: Participant): void;
    removeParticipant(userId: string): Participant | undefined;
    markOffline(userId: string): Participant | undefined;
    assignRole(actorId: string, targetUserId: string, newRole: AssignableRole): Participant;
    transferHost(actorId: string, targetUserId: string): {
        previousHost: Participant;
        newHost: Participant;
    };
    selectAutoHostCandidate(): Participant | undefined;
    listParticipants(): Participant[];
    getOnlineCount(): number;
    getSnapshot(selfUserId: string): RoomSnapshotDTO;
}
//# sourceMappingURL=Room.d.ts.map