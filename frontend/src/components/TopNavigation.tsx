import type { RoomRole } from "@watchparty/shared";
import { Check, Copy, LogOut, Radio, Share2, Tv } from "lucide-react";
import { useState } from "react";

export function TopNavigation(props: {
  roomTitle: string;
  roomCode: string;
  selfRole: RoomRole;
  connected: boolean;
  onOpenInvite: () => void;
  onRequestLeave: () => void;
}) {
  const [copiedCode, setCopiedCode] = useState(false);

  const roleBadgeClass =
    props.selfRole === "HOST"
      ? "wp-badge wp-badge-host"
      : props.selfRole === "MODERATOR"
        ? "wp-badge wp-badge-mod"
        : "wp-badge wp-badge-participant";

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        borderBottom: "1px solid rgba(255,255,255,0.08)",
        background: "rgba(9, 9, 11, 0.82)",
        backdropFilter: "blur(14px)",
      }}
    >
      <div
        style={{
          maxWidth: 1520,
          margin: "0 auto",
          padding: "10px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              boxShadow: "0 4px 14px rgba(99, 102, 241, 0.35)",
            }}
          >
            <Tv size={18} color="#fff" />
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span
                style={{
                  fontWeight: 600,
                  fontSize: 15,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  maxWidth: 260,
                }}
              >
                {props.roomTitle}
              </span>
              <button
                type="button"
                className="wp-btn"
                style={{ padding: "3px 9px", fontSize: 11, borderRadius: 999 }}
                onClick={() => {
                  void navigator.clipboard.writeText(props.roomCode);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1500);
                }}
                title="Copy Room Code"
              >
                {copiedCode ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                <span>{props.roomCode}</span>
              </button>
              <span className={roleBadgeClass}>{props.selfRole}</span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 12,
                  color: props.connected ? "#34d399" : "#f87171",
                  fontWeight: 500,
                }}
              >
                <Radio size={13} />
                {props.connected ? "Live" : "Reconnecting..."}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" className="wp-btn" onClick={props.onOpenInvite}>
            <Share2 size={14} />
            <span>Invite</span>
          </button>
          <button type="button" className="wp-btn wp-btn-danger" onClick={props.onRequestLeave}>
            <LogOut size={14} />
            <span>Leave</span>
          </button>
        </div>
      </div>
    </header>
  );
}
