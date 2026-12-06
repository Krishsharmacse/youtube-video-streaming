import type { PlayStatus, PlaybackStateDTO } from "@watchparty/shared";
export declare class PlaybackState {
    videoId: string;
    playState: PlayStatus;
    baseTimeSec: number;
    playbackRate: number;
    serverTimestampMs: number;
    version: number;
    updatedBy: string;
    constructor(initial?: Partial<PlaybackStateDTO>);
    computeEffectiveTime(nowMs?: number): number;
    toDTO(): PlaybackStateDTO;
    static fromRedisHash(hash: Record<string, string>): PlaybackState;
}
//# sourceMappingURL=PlaybackState.d.ts.map