import type { ChatMessageDTO } from "@watchparty/shared";
import { MessageSquare, Send } from "lucide-react";
import { useState } from "react";
import type { ReactionEvent } from "../hooks/useWatchPartySocket.ts";

const EMOJIS = ["🔥", "😂", "👏", "😮", "❤️"];

export function ChatPanel(props: {
  messages: ChatMessageDTO[];
  reactions: ReactionEvent[];
  onSendChat: (body: string) => Promise<unknown>;
  onSendReaction: (emoji: string) => Promise<unknown>;
}) {
  const [text, setText] = useState("");

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
          <MessageSquare size={16} />
          <span>Room Chat</span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              className="btn"
              style={{ padding: "3px 7px", fontSize: 14 }}
              onClick={() => void props.onSendReaction(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {props.reactions.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 12 }}>
          {props.reactions.map((r) => (
            <span
              key={r.id}
              style={{
                background: "#1e293b",
                borderRadius: 999,
                padding: "2px 8px",
              }}
            >
              {r.emoji} {r.username}
            </span>
          ))}
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          height: 220,
          overflowY: "auto",
          padding: 8,
          borderRadius: 8,
          background: "#0b1220",
          border: "1px solid #1e293b",
        }}
      >
        {props.messages.length === 0 ? (
          <div style={{ fontSize: 12, color: "#64748b", margin: "auto" }}>
            No messages yet. Say hello!
          </div>
        ) : (
          props.messages.map((m) => (
            <div key={m.id} style={{ fontSize: 13, lineHeight: 1.4 }}>
              <strong style={{ color: "#93c5fd" }}>{m.username}: </strong>
              <span>{m.body}</span>
            </div>
          ))
        )}
      </div>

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
        <input
          className="input"
          placeholder="Type a message..."
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn btn-primary" type="submit">
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
