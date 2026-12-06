import type { ChatMessageDTO } from "@watchparty/shared";
import { MessageSquare, Send, Smile } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactionEvent } from "../hooks/useWatchPartySocket.ts";

const QUICK_EMOJIS = ["🔥", "😂", "👏", "😮", "❤️"];
const PICKER_EMOJIS = ["🔥", "😂", "👏", "😮", "❤️", "🎉", "🎬", "👀", "💯", "🙌", "🤩", "😎"];

function formatMsgTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function ChatPanel(props: {
  messages: ChatMessageDTO[];
  reactions: ReactionEvent[];
  selfUserId?: string;
  onlineCount?: number;
  onSendChat: (body: string) => Promise<unknown>;
  onSendReaction: (emoji: string) => Promise<unknown>;
}) {
  const [text, setText] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [props.messages.length]);

  return (
    <div className="wp-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14 }}>
          <MessageSquare size={15} color="#818cf8" />
          <span>Room Chat</span>
          {props.onlineCount !== undefined && (
            <span style={{ fontSize: 11.5, color: "#34d399", fontWeight: 500 }}>
              • {props.onlineCount} online
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 3 }}>
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="wp-btn"
              style={{ padding: "3px 6px", fontSize: 13 }}
              onClick={() => void props.onSendReaction(emoji)}
              title={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Live Reactions */}
      {props.reactions.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 12 }}>
          {props.reactions.map((r) => (
            <span
              key={r.id}
              style={{
                background: "rgba(99, 102, 241, 0.16)",
                border: "1px solid rgba(99, 102, 241, 0.3)",
                borderRadius: 999,
                padding: "2px 9px",
              }}
            >
              {r.emoji} {r.username}
            </span>
          ))}
        </div>
      )}

      {/* Message List */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          height: 300,
          overflowY: "auto",
          padding: 10,
          borderRadius: 10,
          background: "rgba(9, 9, 11, 0.65)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        {props.messages.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "auto", textAlign: "center" }}>
            No messages yet. Start the conversation!
          </div>
        ) : (
          props.messages.map((m) => {
            const isOwn = props.selfUserId && m.userId === props.selfUserId;
            return (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: isOwn ? "flex-end" : "flex-start",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: isOwn ? "#a5b4fc" : "#d4d4d8" }}>
                    {m.username}
                  </span>
                  <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                    {formatMsgTime(m.createdAtIso)}
                  </span>
                </div>
                <div
                  style={{
                    maxWidth: "85%",
                    padding: "7px 11px",
                    borderRadius: 10,
                    fontSize: 13,
                    lineHeight: 1.4,
                    background: isOwn ? "rgba(99, 102, 241, 0.22)" : "rgba(255, 255, 255, 0.06)",
                    border: isOwn
                      ? "1px solid rgba(99, 102, 241, 0.4)"
                      : "1px solid rgba(255, 255, 255, 0.06)",
                  }}
                >
                  {m.body}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Emoji Picker Popover */}
      {showPicker && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 4,
            padding: 8,
            borderRadius: 10,
            background: "#18181f",
            border: "1px solid var(--border-strong)",
          }}
        >
          {PICKER_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              className="wp-btn"
              style={{ padding: "4px 7px", fontSize: 15 }}
              onClick={() => {
                setText((prev) => prev + em);
                setShowPicker(false);
              }}
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = text.trim();
          if (!trimmed) return;
          void props.onSendChat(trimmed);
          setText("");
        }}
        style={{ display: "flex", gap: 6 }}
      >
        <button
          type="button"
          className="wp-btn"
          style={{ padding: "8px 10px" }}
          onClick={() => setShowPicker((v) => !v)}
          title="Emoji Picker"
        >
          <Smile size={15} />
        </button>
        <input
          className="wp-input"
          placeholder="Message the room..."
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="wp-btn wp-btn-primary" type="submit">
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
