import type { Participant } from "../domain/Participant.js";
import type { IQueueProducer } from "../queues/QueueProducer.js";
export declare class AccessControlService {
    private readonly queues;
    constructor(queues: IQueueProducer);
    assertPlaybackControl(roomId: string, actor: Participant): Promise<void>;
    assertReviewRequests(roomId: string, actor: Participant): Promise<void>;
    assertManageRoles(roomId: string, actor: Participant): Promise<void>;
    assertRemoveParticipant(roomId: string, actor: Participant, target: Participant): Promise<void>;
    assertTransferHost(roomId: string, actor: Participant, target: Participant): Promise<void>;
    private recordDenied;
}
//# sourceMappingURL=AccessControlService.d.ts.map