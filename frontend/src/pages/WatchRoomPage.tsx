import { canControlPlayback } from "@watchparty/shared";
import { MessageSquare, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApprovalInbox } from "../components/ApprovalInbox.tsx";
import { ChatPanel } from "../components/ChatPanel.tsx";
import { InviteDialog } from "../components/InviteDialog.tsx";
import { LeaveRoomDialog } from "../components/LeaveRoomDialog.tsx";
import { ParticipantList } from "../components/ParticipantList.tsx";
import { useToast } from "../components/ToastProvider.tsx";
import { TopNavigation } from "../components/TopNavigation.tsx";
import { VideoPlayerControls } from "../components/VideoPlayerControls.tsx";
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

  const { showToast } = useToast();
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  const [volume, setVolume] = useState(100);
  const [muted, setMuted] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "participants">("chat");

  const getTimeRef = useRef<() => number>(() => 0);
  const fullscreenToggleRef = useRef<() => void>(() => undefined);

  const canControl = canControlPlayback(wp.selfRole);
  const onlineCount = wp.participants.filter((p) => p.online).length;

  useEffect(() => {
    if (wp.errorMsg) {
      showToast(wp.errorMsg, "error");
      wp.clearError();
    }
  }, [wp.errorMsg, wp.clearError, showToast]);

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
      <div style={{ maxWidth: 440, margin: "96px auto", padding: 16 }}>
        <div className="wp-card" style={{ padding: 24, textAlign: "center", display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>Disconnected from Room</h2>
          <p style={{ margin: 0, color: "#fca5a5", fontSize: 14 }}>{wp.kickedReason}</p>
          <button className="wp-btn wp-btn-primary" onClick={props.onExit}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <TopNavigation
        roomTitle={wp.snapshot?.title ?? `Room ${props.session.roomCode}`}
        roomCode={props.session.roomCode}
        selfRole={wp.selfRole}
        connected={wp.connected}
        onOpenInvite={() => setShowInvite(true)}
        onRequestLeave={() => setShowLeaveConfirm(true)}
      />

      <main className="wp-room-grid" style={{ width: "100%", flex: 1 }}>
        {/* Left 70%: Video Player, Controls, Quick Pick, Approval Inbox */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <YouTubePlayer
            playback={wp.playback}
            clockOffsetMs={wp.clockOffsetMs}
            canControl={canControl}
            volume={volume}
            muted={muted}
            onLocalPlay={(time) => void wp.play(time)}
            onLocalPause={(time) => void wp.pause(time)}
            onLocalSeek={(time) => void wp.seek(time)}
            onTimeRef={(getter) => {
              getTimeRef.current = getter;
            }}
            onProgress={(current, duration) => setProgress({ current, duration })}
            onFullscreenRef={(fn) => {
              fullscreenToggleRef.current = fn;
            }}
          />

          <VideoPlayerControls
            canControl={canControl}
            isPlaying={wp.playback?.playState === "PLAYING"}
            playbackRate={wp.playback?.playbackRate ?? 1}
            currentSec={progress.current}
            durationSec={progress.duration}
            connected={wp.connected}
            volume={volume}
            muted={muted}
            onPlay={() => void wp.play(getTimeRef.current())}
            onPause={() => void wp.pause(getTimeRef.current())}
            onSeek={(t) => void wp.seek(t)}
            onSetSpeed={(r) => void wp.setSpeed(r)}
            onChangeVideo={(v) => void wp.changeVideo(v)}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleFullscreen={() => fullscreenToggleRef.current()}
          />

          {canControl && (
            <div className="wp-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>Quick Pick — Click a Video to Play</div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(155px, 1fr))",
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
                        border: active ? "2px solid #6366f1" : "1px solid var(--border-subtle)",
                        background: "rgba(9, 9, 11, 0.7)",
                        color: "#f8fafc",
                        cursor: "pointer",
                        transition: "transform 0.15s ease, border-color 0.15s ease",
                      }}
                    >
                      <img
                        src={`https://i.ytimg.com/vi/${vid.id}/hqdefault.jpg`}
                        alt={vid.title}
                        style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }}
                      />
                      <div style={{ padding: "8px 10px" }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{vid.title}</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{vid.tag}</div>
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

          {/* Mobile Tabs for Chat & Participants */}
          <div className="wp-mobile-tabs">
            <button
              type="button"
              className={`wp-btn ${mobileTab === "chat" ? "wp-btn-primary" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setMobileTab("chat")}
            >
              <MessageSquare size={14} /> Chat
            </button>
            <button
              type="button"
              className={`wp-btn ${mobileTab === "participants" ? "wp-btn-primary" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setMobileTab("participants")}
            >
              <Users size={14} /> Participants ({wp.participants.length})
            </button>
          </div>
        </div>

        {/* Right 30%: Participants & Discord-Style Chat */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <div className={mobileTab === "participants" ? "" : "wp-sidebar-desktop-only"}>
            <ParticipantList
              participants={wp.participants}
              selfUserId={wp.snapshot?.selfUserId ?? props.session.userId}
              selfRole={wp.selfRole}
              onAssignRole={(userId, role) => void wp.assignRole(userId, role)}
              onRemoveParticipant={(userId) => void wp.removeParticipant(userId)}
              onTransferHost={(userId) => void wp.transferHost(userId)}
              onOpenInvite={() => setShowInvite(true)}
            />
          </div>

          <div className={mobileTab === "chat" ? "" : "wp-sidebar-desktop-only"}>
            <ChatPanel
              messages={wp.messages}
              reactions={wp.reactions}
              selfUserId={wp.snapshot?.selfUserId ?? props.session.userId}
              onlineCount={onlineCount}
              onSendChat={wp.sendChat}
              onSendReaction={wp.sendReaction}
            />
          </div>
        </div>
      </main>

      <InviteDialog
        open={showInvite}
        roomCode={props.session.roomCode}
        onClose={() => setShowInvite(false)}
      />

      <LeaveRoomDialog
        open={showLeaveConfirm}
        isHost={wp.selfRole === "HOST"}
        onCancel={() => setShowLeaveConfirm(false)}
        onConfirm={() => {
          setShowLeaveConfirm(false);
          void wp.leaveRoom().finally(props.onExit);
        }}
      />
    </div>
  );
}
