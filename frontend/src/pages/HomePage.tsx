import { LogOut, ShieldCheck, Tv } from "lucide-react";
import { useState } from "react";
import {
  type AuthResponse,
  authenticateGuest,
  createRoom,
  getRoomSummary,
  loginUser,
  registerUser,
  verify2FA,
} from "../lib/api.ts";

export interface ActiveSession {
  token: string;
  userId: string;
  username: string;
  roomCode: string;
}

function loadStoredAuth(): AuthResponse | null {
  try {
    const raw = localStorage.getItem("wp_auth");
    return raw ? (JSON.parse(raw) as AuthResponse) : null;
  } catch {
    return null;
  }
}

export function HomePage(props: {
  initialRoomCode?: string;
  onEnterRoom: (session: ActiveSession) => void;
}) {
  const [auth, setAuth] = useState<AuthResponse | null>(loadStoredAuth);
  const [authMode, setAuthMode] = useState<"login" | "register" | "guest">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  const [joinCode, setJoinCode] = useState(props.initialRoomCode ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      if (authMode === "guest") {
        const res = await authenticateGuest(username.trim());
        localStorage.setItem("wp_auth", JSON.stringify(res));
        setAuth(res);
      } else if (authMode === "register") {
        const challenge = await registerUser({
          username: username.trim(),
          email: email.trim(),
          password,
        });
        setChallengeId(challenge.challengeId);
        setInfoMsg(challenge.message);
      } else {
        const challenge = await loginUser({ email: email.trim(), password });
        setChallengeId(challenge.challengeId);
        setInfoMsg(challenge.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2FA(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await verify2FA({ challengeId, otp: otp.trim() });
      localStorage.setItem("wp_auth", JSON.stringify(res));
      setAuth(res);
      setChallengeId(null);
      setOtp("");
      setInfoMsg(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "2FA verification failed");
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem("wp_auth");
    setAuth(null);
    setChallengeId(null);
    setOtp("");
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      const res = await createRoom(auth.token, {
        title: title.trim() || undefined,
        videoUrlOrId: videoUrl.trim() || undefined,
      });
      props.onEnterRoom({
        token: auth.token,
        userId: auth.userId,
        username: auth.username,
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
    if (!auth || !joinCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const code = joinCode.trim().toUpperCase();
      await getRoomSummary(code);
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

      {infoMsg && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: "#1d4ed8",
            background: "rgba(30, 58, 138, 0.35)",
            color: "#bfdbfe",
            fontSize: 13,
          }}
        >
          {infoMsg}
        </div>
      )}

      {!auth ? (
        challengeId ? (
          <form
            className="card"
            onSubmit={handleVerify2FA}
            style={{ maxWidth: 440, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
              <ShieldCheck size={18} color="#3b82f6" />
              <span>Enter 2FA Verification Code</span>
            </div>
            <input
              className="input"
              placeholder="6-digit code from email"
              inputMode="numeric"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setChallengeId(null);
                  setOtp("");
                }}
              >
                Back
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} type="submit" disabled={loading}>
                {loading ? "Verifying..." : "Verify & Login"}
              </button>
            </div>
          </form>
        ) : (
          <form
            className="card"
            onSubmit={handleAuthSubmit}
            style={{ maxWidth: 460, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}
          >
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={`btn ${authMode === "login" ? "btn-primary" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setAuthMode("login")}
              >
                Login
              </button>
              <button
                type="button"
                className={`btn ${authMode === "register" ? "btn-primary" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setAuthMode("register")}
              >
                Register
              </button>
              <button
                type="button"
                className={`btn ${authMode === "guest" ? "btn-primary" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setAuthMode("guest")}
              >
                Guest
              </button>
            </div>

            {(authMode === "register" || authMode === "guest") && (
              <input
                className="input"
                placeholder={authMode === "guest" ? "Guest display name" : "Username"}
                maxLength={40}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            )}

            {authMode !== "guest" && (
              <>
                <input
                  className="input"
                  type="email"
                  placeholder="Email address"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  className="input"
                  type="password"
                  placeholder="Password (min 6 chars)"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </>
            )}

            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading
                ? "Please wait..."
                : authMode === "login"
                  ? "Login (Send 2FA Code)"
                  : authMode === "register"
                    ? "Create Account"
                    : "Continue as Guest"}
            </button>
          </form>
        )
      ) : (
        <>
          <div
            className="card"
            style={{
              marginBottom: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span>
                Signed in as <strong>{auth.username}</strong>{" "}
                <span style={{ color: "#94a3b8" }}>
                  {auth.email ? `(${auth.email})` : "(Guest)"}
                </span>
              </span>
              {auth.email && (
                <span
                  className="badge"
                  style={{
                    background: "rgba(22, 163, 74, 0.2)",
                    color: "#86efac",
                    border: "1px solid rgba(22, 163, 74, 0.45)",
                  }}
                >
                  ✓ Verified
                </span>
              )}
            </div>
            <button className="btn" onClick={handleLogout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: 16,
            }}
          >
            <form
              className="card"
              onSubmit={handleCreate}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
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
              <button className="btn btn-primary" type="submit" disabled={loading}>
                {loading ? "Creating..." : "Create Watch Party"}
              </button>
            </form>

            <form
              className="card"
              onSubmit={handleJoin}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <h2 style={{ margin: 0, fontSize: 18 }}>Join Existing Room</h2>
              <input
                className="input"
                placeholder="Enter 6-char room code (e.g. ABC123)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
              <button className="btn" type="submit" disabled={loading || !joinCode.trim()}>
                {loading ? "Joining..." : "Join Watch Party"}
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
