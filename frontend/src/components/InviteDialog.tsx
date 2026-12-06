import { Check, Copy, Link2, X } from "lucide-react";
import { useState } from "react";

export function InviteDialog(props: {
  open: boolean;
  roomCode: string;
  onClose: () => void;
}) {
  const [copiedLink, setCopiedLink] = useState(false);

  if (!props.open) return null;
  const inviteUrl = `${window.location.origin}/?room=${props.roomCode}`;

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
      <div className="wp-card" style={{ maxWidth: 440, width: "100%", padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Link2 size={18} color="#818cf8" />
            <h3 style={{ margin: 0, fontSize: 17 }}>Invite Friends</h3>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            style={{ background: "transparent", border: "none", color: "#71717a", cursor: "pointer" }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
          Share this link or room code <strong style={{ color: "#fff" }}>{props.roomCode}</strong> to watch together in real time.
        </p>

        <div style={{ display: "flex", gap: 8 }}>
          <input className="wp-input" readOnly value={inviteUrl} />
          <button
            type="button"
            className="wp-btn wp-btn-primary"
            onClick={() => {
              void navigator.clipboard.writeText(inviteUrl);
              setCopiedLink(true);
              setTimeout(() => setCopiedLink(false), 1800);
            }}
          >
            {copiedLink ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedLink ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
