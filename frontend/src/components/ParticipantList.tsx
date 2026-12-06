import type { AssignableRole, ParticipantDTO, RoomRole } from "@watchparty/shared";
import { Crown, Shield, UserMinus, UserPlus, Users } from "lucide-react";

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

export function ParticipantList(props: {
  participants: ParticipantDTO[];
  selfUserId: string;
  selfRole: RoomRole;
  onAssignRole: (userId: string, role: AssignableRole) => void;
  onRemoveParticipant: (userId: string) => void;
  onTransferHost: (userId: string) => void;
  onOpenInvite?: () => void;
}) {
  const isHost = props.selfRole === "HOST";
  const onlineCount = props.participants.filter((p) => p.online).length;

  return (
    <div className="wp-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14 }}>
          <Users size={15} color="#818cf8" />
          <span>Participants</span>
          <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>
            {onlineCount}/{props.participants.length} online
          </span>
        </div>
        {props.onOpenInvite && (
          <button
            type="button"
            className="wp-btn"
            style={{ padding: "4px 8px", fontSize: 12 }}
            onClick={props.onOpenInvite}
          >
            <UserPlus size={13} /> Invite
          </button>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 240, overflowY: "auto" }}>
        {props.participants.map((p) => {
          const isSelf = p.userId === props.selfUserId;
          const badgeClass =
            p.role === "HOST"
              ? "wp-badge wp-badge-host"
              : p.role === "MODERATOR"
                ? "wp-badge wp-badge-mod"
                : "wp-badge wp-badge-participant";

          return (
            <div
              key={p.userId}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "7px 8px",
                borderRadius: 9,
                background: isSelf ? "rgba(99, 102, 241, 0.08)" : "transparent",
                transition: "background 0.15s ease",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                <div style={{ position: "relative", flexShrink: 0 }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      background:
                        p.role === "HOST"
                          ? "linear-gradient(135deg, #6366f1, #a855f7)"
                          : "rgba(255,255,255,0.09)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#fff",
                    }}
                  >
                    {getInitials(p.username)}
                  </div>
                  <span
                    style={{
                      position: "absolute",
                      bottom: -1,
                      right: -1,
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      background: p.online ? "#10b981" : "#52525b",
                      border: "2px solid #121218",
                    }}
                    title={p.online ? "Online" : "Offline"}
                  />
                </div>

                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 500,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: 110,
                      }}
                    >
                      {p.username}
                    </span>
                    {isSelf && (
                      <span style={{ fontSize: 11, color: "#818cf8", fontWeight: 500 }}>(You)</span>
                    )}
                    <span className={badgeClass}>{p.role}</span>
                  </div>
                </div>
              </div>

              {isHost && !isSelf && p.role !== "HOST" && (
                <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  <select
                    className="wp-select"
                    style={{ width: "auto", padding: "3px 6px", fontSize: 11.5 }}
                    value={p.role}
                    onChange={(e) => props.onAssignRole(p.userId, e.target.value as AssignableRole)}
                    title="Assign role"
                  >
                    <option value="PARTICIPANT">Participant</option>
                    <option value="MODERATOR">Moderator</option>
                    <option value="VIEWER">Viewer</option>
                  </select>
                  {p.online && (
                    <button
                      type="button"
                      className="wp-btn"
                      style={{ padding: "4px 6px" }}
                      onClick={() => props.onTransferHost(p.userId)}
                      title="Transfer Host"
                    >
                      <Crown size={12} color="#f59e0b" />
                    </button>
                  )}
                  <button
                    type="button"
                    className="wp-btn wp-btn-danger"
                    style={{ padding: "4px 6px" }}
                    onClick={() => props.onRemoveParticipant(p.userId)}
                    title="Remove participant"
                  >
                    <UserMinus size={12} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isHost && (
        <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
          <Shield size={12} color="#818cf8" />
          <span>Host controls: promote Moderators, transfer Host, or remove users.</span>
        </div>
      )}
    </div>
  );
}
