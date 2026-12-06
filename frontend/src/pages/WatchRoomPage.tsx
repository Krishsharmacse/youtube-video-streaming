import { canControlPlayback } from "@watchparty/shared";
import { Copy, LogOut, Pause, Play, RotateCcw, RotateCw, SkipForward, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApprovalInbox } from "../components/ApprovalInbox.tsx";
import { ChatPanel } from "../components/ChatPanel.tsx";
import { ParticipantList } from "../components/ParticipantList.tsx";
import { YouTubePlayer } from "../components/YouTubePlayer.tsx";
import { useWatchPartySocket } from "../hooks/useWatchPartySocket.ts";
import type { ActiveSession } from "./HomePage.tsx";

const RECOMMENDED_VIDEOS = [
  { id: "usSA3mPzOJY", title: "Track 1", tag: "Music" },
  { id: "cYOB941gyXI", title: "Track 2", tag: "Music" },
  { id: "aqvpd3MYuJE", title: "Track 3", tag: "Music" },
  { id: "vDliUg9gGdA", title: "Track 4", tag: "Music" },
  { id: "284Ov7ysmfA", title: "Track 5", tag: "Music" },
];

export function WatchRoomPage(props: {
  session: ActiveSession;
  onExit: () => void;
}) {
  const wp = useWatchPartySocket({
    token: props.session.token,
    roomCode: props.session.roomCode,
    username: props.session.username,
  });

  const [videoInput, setVideoInput] = useState("");
  const [seekInput, setSeekInput] = useState("");
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  const getTimeRef = useRef<() => number>(() => 0);

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${m}:${pad(rem)}`;
  };

  const canControl = canControlPlayback(wp.selfRole);

  useEffect(() => {
    if (!canControl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "ArrowLeft" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        void wp.seek(Math.max(0, getTimeRef.current() - 10));
      } else if (e.key === "ArrowRight" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        void wp.seek(getTimeRef.current() + 10);
      } else if (e.key === " " || e.key === "k" || e.key === "K") {
        e.preventDefault();
        const t = getTimeRef.current();
        if (wp.playback?.playState === "PLAYING") {
          void wp.pause(t);
        } else {
          void wp.play(t);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canControl, wp]);

  if (wp.kickedReason) {
    return (
      <div style={{ maxWidth: 480, margin: "80px auto", padding: 16 }}>
        <div className="card" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0 }}>Disconnected from Room</h2>
          <p style={{ margin: 0, color: "#fca5a5" }}>{wp.kickedReason}</p>
          <button className="btn btn-primary" onClick={props.onExit}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 1320, margin: "0 auto", padding: 16 }}>
      {/* Header */}
      <header
        className="card"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>
            {wp.snapshot?.title ?? `Room ${props.session.roomCode}`}
          </h1>
          <span className="badge badge-participant">Code: {props.session.roomCode}</span>
          <span className={wp.selfRole === "HOST" ? "badge badge-host" : wp.selfRole === "MODERATOR" ? "badge badge-moderator" : "badge badge-participant"}>
            {wp.selfRole}
          </span>
          <span style={{ fontSize: 12, color: wp.connected ? "#4ade80" : "#f87171" }}>
            {wp.connected ? "● Live" : "○ Reconnecting..."}
          </span>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn"
            onClick={() => {
              const url = `${window.location.origin}/?room=${props.session.roomCode}`;
              void navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            <Copy size={14} /> {copied ? "Copied!" : "Copy Invite Link"}
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              void wp.leaveRoom().finally(props.onExit);
            }}
          >
            <LogOut size={14} /> Leave
          </button>
        </div>
      </header>

      {wp.errorMsg && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: "#b91c1c",
            background: "rgba(127, 29, 29, 0.35)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 13,
          }}
        >
          <span>{wp.errorMsg}</span>
          <button className="btn" onClick={wp.clearError}>
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 2fr) minmax(320px, 1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        {/* Left: Video + Host/Mod Controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <YouTubePlayer
            playback={wp.playback}
            clockOffsetMs={wp.clockOffsetMs}
            canControl={canControl}
            onLocalPlay={(time) => void wp.play(time)}
            onLocalPause={(time) => void wp.pause(time)}
            onLocalSeek={(time) => void wp.seek(time)}
            onTimeRef={(getter) => {
              getTimeRef.current = getter;
            }}
            onProgress={(current, duration) => setProgress({ current, duration })}
          />

          {canControl && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {progress.duration > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "#cbd5e1" }}>
                  <span style={{ minWidth: 46 }}>{formatTime(progress.current)}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.floor(progress.duration)}
                    value={Math.min(Math.floor(progress.current), Math.floor(progress.duration))}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setProgress((p) => ({ ...p, current: next }));
                      void wp.seek(next);
                    }}
                    style={{ flex: 1, accentColor: "#ef4444", cursor: "pointer" }}
                    title="Slide to seek video"
                  />
                  <span style={{ minWidth: 110, textAlign: "right", color: "#94a3b8" }}>
                    {formatTime(progress.duration)} (-{formatTime(Math.max(0, progress.duration - progress.current))})
                  </span>
                </div>
              )}

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <button
                className="btn"
                onClick={() => void wp.seek(Math.max(0, getTimeRef.current() - 10))}
                title="Rewind 10s"
              >
                <RotateCcw size={14} /> -10s
              </button>
              <button className="btn" onClick={() => void wp.play(getTimeRef.current())}>
                <Play size={14} /> Play
              </button>
              <button className="btn" onClick={() => void wp.pause(getTimeRef.current())}>
                <Pause size={14} /> Pause
              </button>
              <button
                className="btn"
                onClick={() => void wp.seek(getTimeRef.current() + 10)}
                title="Forward 10s"
              >
                +10s <RotateCw size={14} />
              </button>

              <select
                className="input"
                style={{ width: "auto", padding: "7px 10px", fontSize: 13 }}
                value={wp.playback?.playbackRate ?? 1}
                onChange={(e) => void wp.setSpeed(Number(e.target.value))}
                title="Playback Speed"
              >
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const sec = Number(seekInput);
                  if (Number.isFinite(sec) && sec >= 0) {
                    void wp.seek(sec);
                    setSeekInput("");
                  }
                }}
                style={{ display: "flex", gap: 6 }}
              >
                <input
                  className="input"
                  style={{ width: 130 }}
                  placeholder="Seek (sec)"
                  value={seekInput}
                  onChange={(e) => setSeekInput(e.target.value)}
                />
                <button className="btn" type="submit">
                  <SkipForward size={14} /> Seek
                </button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!videoInput.trim()) return;
                  void wp.changeVideo(videoInput.trim());
                  setVideoInput("");
                }}
                style={{ display: "flex", gap: 6, flex: 1, minWidth: 240 }}
              >
                <input
                  className="input"
                  placeholder="Paste YouTube URL or Video ID..."
                  value={videoInput}
                  onChange={(e) => setVideoInput(e.target.value)}
                />
                <button className="btn btn-primary" type="submit">
                  <Video size={14} /> Load
                </button>
              </form>
              </div>
            </div>
          )}

          {canControl && (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>Quick Pick — Click a Video to Play</div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
                  gap: 10,
                }}
              >
                {RECOMMENDED_VIDEOS.map((vid) => {
                  const active = wp.playback?.videoId === vid.id;
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => void wp.changeVideo(vid.id)}
                      style={{
                        textAlign: "left",
                        padding: 0,
                        borderRadius: 10,
                        overflow: "hidden",
                        border: active ? "2px solid #ef4444" : "1px solid #1e293b",
                        background: "#0b1220",
                        color: "#f8fafc",
                        cursor: "pointer",
                      }}
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                        alt={vid.title}
                        style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }}
                      />
                      <div style={{ padding: "8px 10px" }}>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            lineHeight: 1.3,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                          }}
                        >
                          {vid.title}
                        </div>
                        <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>{vid.tag}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <ApprovalInbox
            selfRole={wp.selfRole}
            pendingRequests={wp.pendingRequests}
            onRequestChange={wp.requestChange}
            onReviewRequest={wp.reviewRequest}
            getCurrentTime={() => getTimeRef.current()}
          />
        </div>

        {/* Right: Participants + Chat */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <ParticipantList
            participants={wp.participants}
            selfUserId={wp.snapshot?.selfUserId ?? props.session.userId}
            selfRole={wp.selfRole}
            onAssignRole={(userId, role) => void wp.assignRole(userId, role)}
            onRemoveParticipant={(userId) => void wp.removeParticipant(userId)}
            onTransferHost={(userId) => void wp.transferHost(userId)}
          />

          <ChatPanel
            messages={wp.messages}
            reactions={wp.reactions}
            onSendChat={wp.sendChat}
            onSendReaction={wp.sendReaction}
          />
        </div>
      </div>
    </div>
  );
}
