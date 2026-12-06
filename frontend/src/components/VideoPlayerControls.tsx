import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${m}:${pad(rem)}`;
}

export function VideoPlayerControls(props: {
  canControl: boolean;
  isPlaying: boolean;
  playbackRate: number;
  currentSec: number;
  durationSec: number;
  connected: boolean;
  volume: number;
  muted: boolean;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (time: number) => void;
  onSetSpeed: (rate: number) => void;
  onChangeVideo: (videoUrlOrId: string) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}) {
  const [videoInput, setVideoInput] = useState("");

  return (
    <div className="wp-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Progress Slider */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "var(--text-secondary)" }}>
        <span style={{ minWidth: 44, fontVariantNumeric: "tabular-nums" }}>
          {formatTime(props.currentSec)}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(props.durationSec))}
          value={Math.min(Math.floor(props.currentSec), Math.max(1, Math.floor(props.durationSec)))}
          disabled={!props.canControl || props.durationSec <= 0}
          onChange={(e) => props.onSeek(Number(e.target.value))}
          style={{
            flex: 1,
            accentColor: "#6366f1",
            cursor: props.canControl ? "pointer" : "not-allowed",
          }}
          title={props.canControl ? "Slide to seek" : "Only Host/Moderator can seek"}
        />
        <span style={{ minWidth: 105, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
          {formatTime(props.durationSec)} (-{formatTime(Math.max(0, props.durationSec - props.currentSec))})
        </span>
      </div>

      {/* Main Control Row */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
          {props.canControl && (
            <>
              <button
                type="button"
                className="wp-btn"
                onClick={() => props.onSeek(Math.max(0, props.currentSec - 10))}
                title="Rewind 10s (J / Left Arrow)"
              >
                <RotateCcw size={14} /> -10s
              </button>
              <button
                type="button"
                className="wp-btn wp-btn-primary"
                onClick={() => (props.isPlaying ? props.onPause() : props.onPlay())}
                title="Play / Pause (K / Space)"
              >
                {props.isPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>{props.isPlaying ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                className="wp-btn"
                onClick={() => props.onSeek(props.currentSec + 10)}
                title="Forward 10s (L / Right Arrow)"
              >
                +10s <RotateCw size={14} />
              </button>

              <select
                className="wp-select"
                style={{ width: "auto", padding: "7px 10px", fontSize: 12.5 }}
                value={props.playbackRate}
                onChange={(e) => props.onSetSpeed(Number(e.target.value))}
                title="Playback Speed"
              >
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>
            </>
          )}

          {/* Volume (available to all users locally) */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: 4 }}>
            <button type="button" className="wp-btn" style={{ padding: "7px 9px" }} onClick={props.onToggleMute}>
              {props.muted || props.volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={props.muted ? 0 : props.volume}
              onChange={(e) => props.onVolumeChange(Number(e.target.value))}
              style={{ width: 72, accentColor: "#6366f1", cursor: "pointer" }}
              title="Local Volume"
            />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: props.connected ? "#34d399" : "#f87171" }}>
            {props.connected ? "● Synced" : "○ Syncing..."}
          </span>
          <button type="button" className="wp-btn" onClick={props.onToggleFullscreen}>
            <Maximize2 size={14} /> Fullscreen
          </button>
        </div>
      </div>

      {/* Video URL Loader (Host/Mod) */}
      {props.canControl && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!videoInput.trim()) return;
            props.onChangeVideo(videoInput.trim());
            setVideoInput("");
          }}
          style={{ display: "flex", gap: 8 }}
        >
          <input
            className="wp-input"
            placeholder="Paste any YouTube URL or 11-char Video ID..."
            value={videoInput}
            onChange={(e) => setVideoInput(e.target.value)}
          />
          <button className="wp-btn wp-btn-primary" type="submit">
            <Video size={14} /> Load Video
          </button>
        </form>
      )}
    </div>
  );
}
