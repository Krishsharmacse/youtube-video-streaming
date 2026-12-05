import { Tv } from "lucide-react";
import { useState } from "react";
import { authenticateGuest, createRoom, getRoomSummary } from "../lib/api.ts";

export interface ActiveSession {
  token: string;
  userId: string;
  username: string;
  roomCode: string;
}

export function HomePage(props: {
  initialRoomCode?: string;
  onEnterRoom: (session: ActiveSession) => void;
}) {
  const [username, setUsername] = useState(() => localStorage.getItem("wp_username") ?? "");
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  const [joinCode, setJoinCode] = useState(props.initialRoomCode ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savedUserId = localStorage.getItem("wp_userId") ?? undefined;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await createRoom({
        username: username.trim(),
        userId: savedUserId,
        title: title.trim() || undefined,
        videoUrlOrId: videoUrl.trim() || undefined,
      });
      localStorage.setItem("wp_userId", res.hostUserId);
      localStorage.setItem("wp_username", res.username);
      props.onEnterRoom({
        token: res.token,
        userId: res.hostUserId,
        username: res.username,
        roomCode: res.roomCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create room");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !joinCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const code = joinCode.trim().toUpperCase();
      await getRoomSummary(code);
      const auth = await authenticateGuest(username.trim(), savedUserId);
      localStorage.setItem("wp_userId", auth.userId);
      localStorage.setItem("wp_username", auth.username);
      props.onEnterRoom({
        token: auth.token,
        userId: auth.userId,
        username: auth.username,
        roomCode: code,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join room");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: 900, margin: "48px auto", padding: "0 16px" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <Tv size={30} color="#ef4444" />
          <h1 style={{ margin: 0, fontSize: 28 }}>YouTube Watch Party</h1>
        </div>
        <p style={{ margin: 0, color: "#94a3b8", fontSize: 14 }}>
          Watch YouTube together in real time with role-based controls and approval workflows.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <label style={{ display: "block", fontSize: 13, color: "#cbd5e1", marginBottom: 6 }}>
          Your Display Name
        </label>
        <input
          className="input"
          placeholder="Enter your username..."
          maxLength={40}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>

      {error && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: "#b91c1c",
            background: "rgba(127, 29, 29, 0.35)",
            color: "#fecaca",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
        }}
      >
        <form className="card" onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Create a Room (Host)</h2>
          <input
            className="input"
            placeholder="Room title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="input"
            placeholder="Initial YouTube URL or Video ID"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={loading || !username.trim()}
          >
            {loading ? "Creating..." : "Create Watch Party"}
          </button>
        </form>

        <form className="card" onSubmit={handleJoin} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Join Existing Room</h2>
          <input
            className="input"
            placeholder="Enter 6-char room code (e.g. ABC123)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          />
          <button
            className="btn"
            type="submit"
            disabled={loading || !username.trim() || !joinCode.trim()}
          >
            {loading ? "Joining..." : "Join Watch Party"}
          </button>
        </form>
      </div>
    </div>
  );
}
