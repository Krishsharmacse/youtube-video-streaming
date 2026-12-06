import { ArrowRight, CheckCircle2, LogOut, Play, ShieldCheck, Sparkles, Tv } from "lucide-react";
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
  const [videoUrl, setVideoUrl] = useState("https://www.youtube.com/watch?v=usSA3mPzOJY");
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
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Brand Bar */}
      <nav
        style={{
          borderBottom: "1px solid var(--border-subtle)",
          background: "rgba(9, 9, 11, 0.7)",
          backdropFilter: "blur(12px)",
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            padding: "14px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 14px rgba(99, 102, 241, 0.35)",
              }}
            >
              <Tv size={18} color="#fff" />
            </div>
            <span style={{ fontWeight: 700, fontSize: 17, letterSpacing: "-0.02em" }}>
              WatchParty
            </span>
          </div>

          {auth && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                <strong style={{ color: "var(--text-primary)" }}>{auth.username}</strong>
              </span>
              {auth.email && (
                <span className="wp-badge wp-badge-verified">
                  <CheckCircle2 size={11} /> Verified
                </span>
              )}
              <button type="button" className="wp-btn" onClick={handleLogout}>
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main style={{ maxWidth: 1040, width: "100%", margin: "48px auto", padding: "0 20px", flex: 1 }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 12px",
              borderRadius: 999,
              background: "rgba(99, 102, 241, 0.14)",
              border: "1px solid rgba(99, 102, 241, 0.3)",
              color: "#a5b4fc",
              fontSize: 12,
              fontWeight: 500,
              marginBottom: 14,
            }}
          >
            <Sparkles size={13} />
            <span>Real-Time Synchronized YouTube Streaming</span>
          </div>
          <h1
            style={{
              margin: "0 0 10px",
              fontSize: "clamp(28px, 4vw, 40px)",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              lineHeight: 1.15,
            }}
          >
            Watch together, perfectly in sync.
          </h1>
          <p style={{ margin: "0 auto", maxWidth: 540, color: "var(--text-secondary)", fontSize: 15, lineHeight: 1.5 }}>
            Create a private theater room, invite friends, manage roles, and chat live with zero drift.
          </p>
        </div>

        {error && (
          <div
            className="wp-card"
            style={{
              maxWidth: 480,
              margin: "0 auto 16px",
              padding: "11px 14px",
              borderColor: "rgba(239, 68, 68, 0.45)",
              background: "rgba(127, 29, 29, 0.25)",
              color: "#fecaca",
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        {infoMsg && (
          <div
            className="wp-card"
            style={{
              maxWidth: 480,
              margin: "0 auto 16px",
              padding: "11px 14px",
              borderColor: "rgba(99, 102, 241, 0.45)",
              background: "rgba(49, 46, 129, 0.28)",
              color: "#c7d2fe",
              fontSize: 13,
            }}
          >
            {infoMsg}
          </div>
        )}

        {!auth ? (
          challengeId ? (
            <form
              className="wp-card"
              onSubmit={handleVerify2FA}
              style={{ maxWidth: 440, margin: "0 auto", padding: 24, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 16 }}>
                <ShieldCheck size={18} color="#818cf8" />
                <span>Enter 2FA Verification Code</span>
              </div>
              <input
                className="wp-input"
                placeholder="6-digit code from email"
                inputMode="numeric"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="wp-btn"
                  onClick={() => {
                    setChallengeId(null);
                    setOtp("");
                  }}
                >
                  Back
                </button>
                <button className="wp-btn wp-btn-primary" style={{ flex: 1 }} type="submit" disabled={loading}>
                  {loading ? "Verifying..." : "Verify & Continue"}
                </button>
              </div>
            </form>
          ) : (
            <form
              className="wp-card"
              onSubmit={handleAuthSubmit}
              style={{ maxWidth: 460, margin: "0 auto", padding: 24, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: 6,
                  padding: 4,
                  borderRadius: 10,
                  background: "rgba(9, 9, 11, 0.7)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {(["login", "register", "guest"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`wp-btn ${authMode === mode ? "wp-btn-primary" : ""}`}
                    style={{
                      border: authMode === mode ? undefined : "none",
                      background: authMode === mode ? undefined : "transparent",
                    }}
                    onClick={() => setAuthMode(mode)}
                  >
                    {mode === "login" ? "Login" : mode === "register" ? "Register" : "Guest"}
                  </button>
                ))}
              </div>

              {(authMode === "register" || authMode === "guest") && (
                <div>
                  <label style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {authMode === "guest" ? "Display Name" : "Username"}
                  </label>
                  <input
                    className="wp-input"
                    placeholder={authMode === "guest" ? "e.g. Alex" : "Choose a username"}
                    maxLength={40}
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
              )}

              {authMode !== "guest" && (
                <>
                  <div>
                    <label style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
                      Email Address
                    </label>
                    <input
                      className="wp-input"
                      type="email"
                      placeholder="you@example.com"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
                      Password
                    </label>
                    <input
                      className="wp-input"
                      type="password"
                      placeholder="Min 6 characters"
                      minLength={6}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </>
              )}

              <button className="wp-btn wp-btn-primary" type="submit" disabled={loading} style={{ marginTop: 4 }}>
                {loading
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Login (Send 2FA Code)"
                    : authMode === "register"
                      ? "Create Account (Send OTP)"
                      : "Continue as Guest"}
                <ArrowRight size={14} />
              </button>
            </form>
          )
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 18,
            }}
          >
            <form
              className="wp-card"
              onSubmit={handleCreate}
              style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div>
                <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>Host a Watch Party</h2>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  Start a new room and control playback for everyone.
                </p>
              </div>
              <input
                className="wp-input"
                placeholder="Room title (optional)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                className="wp-input"
                placeholder="Initial YouTube URL or Video ID"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
              />
              <button className="wp-btn wp-btn-primary" type="submit" disabled={loading}>
                <Play size={14} />
                <span>{loading ? "Creating..." : "Create Watch Party"}</span>
              </button>
            </form>

            <form
              className="wp-card"
              onSubmit={handleJoin}
              style={{ padding: 24, display: "flex", flexDirection: "column", gap: 14 }}
            >
              <div>
                <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>Join Existing Room</h2>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
                  Enter a 6-character room code shared by your host.
                </p>
              </div>
              <input
                className="wp-input"
                placeholder="Room code (e.g. ABC123)"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              />
              <button className="wp-btn" type="submit" disabled={loading || !joinCode.trim()}>
                <ArrowRight size={14} />
                <span>{loading ? "Joining..." : "Join Watch Party"}</span>
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
