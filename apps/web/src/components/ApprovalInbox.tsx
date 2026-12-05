import type {
  ChangeRequestDTO,
  RequestActionType,
  RequestDecision,
  RoomRole,
} from "@watchparty/shared";
import { Check, Inbox, Send, X } from "lucide-react";
import { useState } from "react";

export function ApprovalInbox(props: {
  selfRole: RoomRole;
  pendingRequests: ChangeRequestDTO[];
  onRequestChange: (
    actionType: RequestActionType,
    payload: { time?: number; videoId?: string },
  ) => Promise<unknown>;
  onReviewRequest: (requestId: string, decision: RequestDecision) => Promise<unknown>;
  getCurrentTime: () => number;
}) {
  const canReview = props.selfRole === "HOST" || props.selfRole === "MODERATOR";
  const [videoInput, setVideoInput] = useState("");
  const [seekInput, setSeekInput] = useState("");

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
        <Inbox size={16} />
        <span>
          {canReview ? `Approval Inbox (${props.pendingRequests.length})` : "Request Playback Change"}
        </span>
      </div>

      {!canReview && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              className="btn"
              onClick={() => void props.onRequestChange("PLAY", { time: props.getCurrentTime() })}
            >
              <Send size={13} /> Request Play
            </button>
            <button
              className="btn"
              onClick={() => void props.onRequestChange("PAUSE", { time: props.getCurrentTime() })}
            >
              <Send size={13} /> Request Pause
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const sec = Number(seekInput);
              if (Number.isFinite(sec) && sec >= 0) {
                void props.onRequestChange("SEEK", { time: sec });
                setSeekInput("");
              }
            }}
            style={{ display: "flex", gap: 6 }}
          >
            <input
              className="input"
              placeholder="Seek seconds (e.g. 90)"
              value={seekInput}
              onChange={(e) => setSeekInput(e.target.value)}
            />
            <button className="btn" type="submit">
              Request Seek
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!videoInput.trim()) return;
              void props.onRequestChange("CHANGE_VIDEO", { videoId: videoInput.trim() });
              setVideoInput("");
            }}
            style={{ display: "flex", gap: 6 }}
          >
            <input
              className="input"
              placeholder="YouTube URL or Video ID"
              value={videoInput}
              onChange={(e) => setVideoInput(e.target.value)}
            />
            <button className="btn btn-primary" type="submit">
              Request Video
            </button>
          </form>
        </div>
      )}

      {props.pendingRequests.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 200, overflowY: "auto" }}>
          {props.pendingRequests.map((req) => (
            <div
              key={req.requestId}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 8,
                background: "#0b1220",
                border: "1px solid #1e293b",
                fontSize: 13,
              }}
            >
              <div>
                <strong>{req.username}</strong> requested{" "}
                <span style={{ color: "#93c5fd" }}>{req.actionType}</span>
                {req.payload.videoId ? ` (${req.payload.videoId})` : ""}
                {req.payload.time !== undefined ? ` (${Math.round(req.payload.time)}s)` : ""}
              </div>

              {canReview && (
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    className="btn btn-success"
                    style={{ padding: "4px 8px" }}
                    onClick={() => void props.onReviewRequest(req.requestId, "APPROVED")}
                    title="Approve"
                  >
                    <Check size={13} />
                  </button>
                  <button
                    className="btn btn-danger"
                    style={{ padding: "4px 8px" }}
                    onClick={() => void props.onReviewRequest(req.requestId, "REJECTED")}
                    title="Reject"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {canReview && props.pendingRequests.length === 0 && (
        <div style={{ fontSize: 12, color: "#94a3b8" }}>No pending participant requests.</div>
      )}
    </div>
  );
}
