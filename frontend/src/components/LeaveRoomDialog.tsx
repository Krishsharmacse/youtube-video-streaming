import { AlertTriangle } from "lucide-react";

export function LeaveRoomDialog(props: {
  open: boolean;
  isHost: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!props.open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "rgba(0, 0, 0, 0.72)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div className="wp-card" style={{ maxWidth: 400, width: "100%", padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <AlertTriangle size={20} color="#f59e0b" />
          <h3 style={{ margin: 0, fontSize: 17 }}>Leave Watch Party?</h3>
        </div>
        <p style={{ margin: "0 0 18px", fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {props.isHost
            ? "You are the Host. If you leave without transferring Host, another Moderator or Participant will be promoted after the grace period."
            : "You will be disconnected from the synchronized playback and room chat."}
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="wp-btn" onClick={props.onCancel}>
            Stay in Room
          </button>
          <button type="button" className="wp-btn wp-btn-danger" onClick={props.onConfirm}>
            Leave Room
          </button>
        </div>
      </div>
    </div>
  );
}
