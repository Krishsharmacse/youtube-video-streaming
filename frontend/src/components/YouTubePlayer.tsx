import type { PlaybackStateDTO } from "@watchparty/shared";
import { Maximize2, Minimize2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          width?: string | number;
          height?: string | number;
          videoId?: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (ev: { target: YTPlayer }) => void;
            onStateChange?: (ev: { data: number; target: YTPlayer }) => void;
            onError?: (ev: { data: number }) => void;
          };
        },
      ) => YTPlayer;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  setPlaybackRate: (suggestedRate: number) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }
  });
}

export function YouTubePlayer(props: {
  playback: PlaybackStateDTO | null;
  clockOffsetMs: number;
  canControl: boolean;
  volume?: number;
  muted?: boolean;
  onLocalPlay: (time: number) => void;
  onLocalPause: (time: number) => void;
  onLocalSeek: (time: number) => void;
  onTimeRef?: (getter: () => number) => void;
  onProgress?: (currentSec: number, durationSec: number) => void;
  onFullscreenRef?: (toggle: () => void) => void;
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const currentVideoRef = useRef<string>("");
  const isApplyingRemoteRef = useRef(false);
  const canControlRef = useRef(props.canControl);
  canControlRef.current = props.canControl;
  const latestPlaybackRef = useRef(props.playback);
  latestPlaybackRef.current = props.playback;
  const clockOffsetRef = useRef(props.clockOffsetMs);
  clockOffsetRef.current = props.clockOffsetMs;
  const lastPolledTimeRef = useRef<{ time: number; atMs: number } | null>(null);
  const pendingInitialSeekRef = useRef<number | null>(null);
  const [ytError, setYtError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === wrapperRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = wrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen();
    }
  }, []);

  useEffect(() => {
    props.onFullscreenRef?.(toggleFullscreen);
  }, [props.onFullscreenRef, toggleFullscreen]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playerReady) return;
    if (props.muted) {
      player.mute?.();
    } else {
      player.unMute?.();
      if (props.volume !== undefined) {
        player.setVolume?.(props.volume);
      }
    }
  }, [props.volume, props.muted, playerReady]);

  const applyPlaybackState = useCallback(
    (player: YTPlayer, state: PlaybackStateDTO, clockOffsetMs: number) => {
      if (!state.videoId) return;
      setYtError(null);

      const targetTime =
        state.playState === "PLAYING"
          ? state.baseTimeSec +
            (Math.max(0, Date.now() + clockOffsetMs - state.serverTimestampMs) / 1000) *
              state.playbackRate
          : state.baseTimeSec;

      isApplyingRemoteRef.current = true;
      try {
        if (currentVideoRef.current !== state.videoId) {
          currentVideoRef.current = state.videoId;
          pendingInitialSeekRef.current = targetTime > 1 ? targetTime : null;
          player.loadVideoById(state.videoId, Math.max(0, targetTime));
        } else {
          const localTime = player.getCurrentTime?.() ?? 0;
          if (Math.abs(localTime - targetTime) >= 0.8) {
            player.seekTo(Math.max(0, targetTime), true);
          }
        }

        if (state.playState === "PLAYING") {
          player.playVideo();
          // Mobile browsers may block unmuted autoplay; show tap-to-sync if still not playing after 1.2s
          setTimeout(() => {
            const p = playerRef.current;
            const YTState = window.YT?.PlayerState;
            if (p && YTState && p.getPlayerState?.() !== YTState.PLAYING && !canControlRef.current) {
              setNeedsTapToPlay(true);
            }
          }, 1200);
        } else if (state.playState === "PAUSED") {
          setNeedsTapToPlay(false);
          player.pauseVideo();
        }
        player.setPlaybackRate?.(state.playbackRate || 1);
      } finally {
        setTimeout(() => {
          isApplyingRemoteRef.current = false;
        }, 400);
      }
    },
    [],
  );

  useEffect(() => {
    let mounted = true;
    void loadYouTubeIframeApi().then(() => {
      if (!mounted || !containerRef.current || !window.YT?.Player) return;
      const el = document.createElement("div");
      el.style.width = "100%";
      el.style.height = "100%";
      containerRef.current.innerHTML = "";
      containerRef.current.appendChild(el);

      playerRef.current = new window.YT.Player(el, {
        width: "100%",
        height: "100%",
        ...(latestPlaybackRef.current?.videoId
          ? { videoId: latestPlaybackRef.current.videoId }
          : {}),
        playerVars: {
          autoplay: 0,
          controls: props.canControl ? 1 : 0,
          fs: props.canControl ? 1 : 0,
          cc_load_policy: 0,
          iv_load_policy: 3,
          enablejsapi: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            playerReadyRef.current = true;
            setPlayerReady(true);
            props.onTimeRef?.(() => ev.target.getCurrentTime?.() ?? 0);
            if (latestPlaybackRef.current) {
              applyPlaybackState(ev.target, latestPlaybackRef.current, clockOffsetRef.current);
            }
          },
          onStateChange: (ev) => {
            const YTState = window.YT?.PlayerState;
            if (!YTState) return;

            if (ev.data === YTState.PLAYING) {
              setNeedsTapToPlay(false);
            }

            if (ev.data === YTState.PLAYING && pendingInitialSeekRef.current !== null) {
              const seekTarget = pendingInitialSeekRef.current;
              pendingInitialSeekRef.current = null;
              const current = ev.target.getCurrentTime?.() ?? 0;
              if (Math.abs(current - seekTarget) >= 1.0) {
                ev.target.seekTo(Math.max(0, seekTarget), true);
              }
              return;
            }

            if (isApplyingRemoteRef.current || !canControlRef.current) return;
            const time = ev.target.getCurrentTime?.() ?? 0;
            if (ev.data === YTState.PLAYING) {
              props.onLocalPlay(time);
            } else if (ev.data === YTState.PAUSED) {
              props.onLocalPause(time);
            }
          },
          onError: (ev) => {
            if (ev.data === 101 || ev.data === 150) {
              setYtError("This YouTube video has embedding disabled by the owner. Try another video.");
            } else if (ev.data === 100) {
              setYtError("YouTube video not found or private.");
            } else {
              setYtError(`YouTube player error (code ${ev.data}).`);
            }
          },
        },
      });
    });

    const scrubInterval = setInterval(() => {
      const player = playerRef.current;
      if (!player || !playerReadyRef.current) {
        return;
      }
      const current = player.getCurrentTime?.() ?? 0;
      const duration = player.getDuration?.() ?? 0;
      props.onProgress?.(current, duration);

      if (!canControlRef.current || isApplyingRemoteRef.current) {
        return;
      }
      const now = Date.now();
      const prev = lastPolledTimeRef.current;
      lastPolledTimeRef.current = { time: current, atMs: now };
      if (!prev) return;

      const elapsedSec = (now - prev.atMs) / 1000;
      const expectedMaxDelta = Math.max(2.0, elapsedSec * 2.5);
      if (Math.abs(current - prev.time) > expectedMaxDelta) {
        props.onLocalSeek(current);
      }
    }, 500);

    return () => {
      mounted = false;
      clearInterval(scrubInterval);
      playerReadyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply authoritative server playback state with drift compensation
  useEffect(() => {
    const player = playerRef.current;
    const state = props.playback;
    if (!player || !playerReadyRef.current || !state) return;
    applyPlaybackState(player, state, props.clockOffsetMs);
  }, [props.playback, props.clockOffsetMs, applyPlaybackState]);

  return (
    <div
      ref={wrapperRef}
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "16 / 9",
        overflow: "hidden",
        borderRadius: isFullscreen ? 0 : 12,
        background: "#000",
        border: isFullscreen ? "none" : "1px solid #1e293b",
      }}
    >
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      {!playerReady && (
        <div
          className="wp-skeleton"
          style={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none" }}
        />
      )}
      <button
        type="button"
        onClick={toggleFullscreen}
        title={isFullscreen ? "Exit Fullscreen" : "Watch in Fullscreen"}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          zIndex: 25,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "6px 10px",
          borderRadius: 8,
          border: "1px solid rgba(148, 163, 184, 0.35)",
          background: "rgba(15, 23, 42, 0.78)",
          color: "#f8fafc",
          fontSize: 12,
          fontWeight: 500,
          cursor: "pointer",
        }}
      >
        {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
      </button>
      {!props.canControl && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 10,
            cursor: "not-allowed",
            background: "transparent",
          }}
          title="Playback is controlled by the Host and Moderators"
        />
      )}
      {needsTapToPlay && !props.canControl && (
        <button
          type="button"
          className="wp-btn wp-btn-primary"
          onClick={() => {
            const player = playerRef.current;
            const state = latestPlaybackRef.current;
            if (!player || !state) return;
            const target =
              state.playState === "PLAYING"
                ? state.baseTimeSec +
                  (Math.max(0, Date.now() + clockOffsetRef.current - state.serverTimestampMs) / 1000) *
                    state.playbackRate
                : state.baseTimeSec;
            player.seekTo(Math.max(0, target), true);
            player.playVideo();
            setNeedsTapToPlay(false);
          }}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 30,
            padding: "12px 20px",
            fontSize: 14,
            borderRadius: 999,
          }}
        >
          Tap to Sync & Play
        </button>
      )}
      {!props.playback?.videoId && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#94a3b8",
            fontSize: 14,
            pointerEvents: "none",
          }}
        >
          Waiting for Host or Moderator to load a YouTube video...
        </div>
      )}
      {ytError && (
        <div
          style={{
            position: "absolute",
            bottom: 12,
            left: 12,
            right: 12,
            zIndex: 20,
            padding: "8px 12px",
            borderRadius: 8,
            background: "rgba(127, 29, 29, 0.9)",
            color: "#fecaca",
            fontSize: 13,
          }}
        >
          {ytError}
        </div>
      )}
    </div>
  );
}
