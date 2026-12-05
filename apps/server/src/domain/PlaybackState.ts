import type { PlayStatus, PlaybackStateDTO } from "@watchparty/shared";

export class PlaybackState {
  public videoId: string;
  public playState: PlayStatus;
  public baseTimeSec: number;
  public playbackRate: number;
  public serverTimestampMs: number;
  public version: number;
  public updatedBy: string;

  constructor(initial?: Partial<PlaybackStateDTO>) {
    this.videoId = initial?.videoId ?? "";
    this.playState = initial?.playState ?? "PAUSED";
    this.baseTimeSec = initial?.baseTimeSec ?? 0;
    this.playbackRate = initial?.playbackRate ?? 1.0;
    this.serverTimestampMs = initial?.serverTimestampMs ?? Date.now();
    this.version = initial?.version ?? 0;
    this.updatedBy = initial?.updatedBy ?? "";
  }

  public computeEffectiveTime(nowMs: number = Date.now()): number {
    if (this.playState !== "PLAYING") {
      return Math.max(0, this.baseTimeSec);
    }
    const elapsedSec = Math.max(0, (nowMs - this.serverTimestampMs) / 1000);
    return Math.max(0, this.baseTimeSec + elapsedSec * this.playbackRate);
  }

  public toDTO(): PlaybackStateDTO {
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

  public static fromRedisHash(hash: Record<string, string>): PlaybackState {
    return new PlaybackState({
      videoId: hash.videoId ?? "",
      playState: (hash.playState as PlayStatus) || "PAUSED",
      baseTimeSec: Number(hash.baseTimeSec ?? 0),
      playbackRate: Number(hash.playbackRate ?? 1.0),
      serverTimestampMs: Number(hash.serverTimestampMs ?? Date.now()),
      version: Number(hash.version ?? 0),
      updatedBy: hash.updatedBy ?? "",
    });
  }
}
