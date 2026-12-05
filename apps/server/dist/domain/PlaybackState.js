export class PlaybackState {
    videoId;
    playState;
    baseTimeSec;
    playbackRate;
    serverTimestampMs;
    version;
    updatedBy;
    constructor(initial) {
        this.videoId = initial?.videoId ?? "";
        this.playState = initial?.playState ?? "PAUSED";
        this.baseTimeSec = initial?.baseTimeSec ?? 0;
        this.playbackRate = initial?.playbackRate ?? 1.0;
        this.serverTimestampMs = initial?.serverTimestampMs ?? Date.now();
        this.version = initial?.version ?? 0;
        this.updatedBy = initial?.updatedBy ?? "";
    }
    computeEffectiveTime(nowMs = Date.now()) {
        if (this.playState !== "PLAYING") {
            return Math.max(0, this.baseTimeSec);
        }
        const elapsedSec = Math.max(0, (nowMs - this.serverTimestampMs) / 1000);
        return Math.max(0, this.baseTimeSec + elapsedSec * this.playbackRate);
    }
    toDTO() {
        return {
            videoId: this.videoId,
            playState: this.playState,
            baseTimeSec: this.baseTimeSec,
            playbackRate: this.playbackRate,
            serverTimestampMs: this.serverTimestampMs,
            version: this.version,
            updatedBy: this.updatedBy,
        };
    }
    static fromRedisHash(hash) {
        return new PlaybackState({
            videoId: hash.videoId ?? "",
            playState: hash.playState || "PAUSED",
            baseTimeSec: Number(hash.baseTimeSec ?? 0),
            playbackRate: Number(hash.playbackRate ?? 1.0),
            serverTimestampMs: Number(hash.serverTimestampMs ?? Date.now()),
            version: Number(hash.version ?? 0),
            updatedBy: hash.updatedBy ?? "",
        });
    }
}
//# sourceMappingURL=PlaybackState.js.map