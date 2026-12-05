import type { AssignableRole, ParticipantDTO, RoomRole } from "@watchparty/shared";
import { Crown, Shield, UserMinus, Users } from "lucide-react";

export function ParticipantList(props: {
  participants: ParticipantDTO[];
  selfUserId: string;
  selfRole: RoomRole;
  onAssignRole: (userId: string, role: AssignableRole) => void;
  onRemoveParticipant: (userId: string) => void;
  onTransferHost: (userId: string) => void;
}) {
  const isHost = props.selfRole === "HOST";

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
          <Users size={16} />
          <span>Participants ({props.participants.length})</span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 280, overflowY: "auto" }}>
        {props.participants.map((p) => {
          const isSelf = p.userId === props.selfUserId;
          const badgeClass =
            p.role === "HOST"
              ? "badge badge-host"
              : p.role === "MODERATOR"
                ? "badge badge-moderator"
                : "badge badge-participant";

          return (
            <div
              key={p.userId}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 8,
                background: "#0b1220",
                border: "1px solid #1e293b",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: p.online ? "#22c55e" : "#64748b",
                    flexShrink: 0,
                  }}
                  title={p.online ? "Online" : "Offline"}
                />
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {p.username} {isSelf ? "(You)" : ""}
                </span>
                <span className={badgeClass}>{p.role}</span>
              </div>

              {isHost && !isSelf && p.role !== "HOST" && (
                <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  <select
                    className="input"
                    style={{ width: "auto", padding: "3px 6px", fontSize: 12 }}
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
                      className="btn"
                      style={{ padding: "4px 6px" }}
                      onClick={() => props.onTransferHost(p.userId)}
                      title="Transfer Host"
                    >
                      <Crown size={13} />
                    </button>
                  )}
                  <button
                    className="btn btn-danger"
                    style={{ padding: "4px 6px" }}
                    onClick={() => props.onRemoveParticipant(p.userId)}
                    title="Remove participant"
                  >
                    <UserMinus size={13} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isHost && (
        <div style={{ fontSize: 11, color: "#94a3b8", display: "flex", alignItems: "center", gap: 6 }}>
          <Shield size={12} />
          <span>As Host, you can promote Moderators, transfer Host, or remove users.</span>
        </div>
      )}
    </div>
  );
}
