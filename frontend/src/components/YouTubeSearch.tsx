import { Search, PlayCircle, X } from "lucide-react";
import { useState } from "react";
import type { YouTubeSearchResult } from "../lib/youtube";

export interface YouTubeSearchProps {
  onSelect: (videoId: string) => void;
  placeholder?: string;
}

export function YouTubeSearch(props: YouTubeSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YouTubeSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim() ? true : false;

  async function handleSearch() {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const { searchYouTube } = await import("../lib/youtube");
      const list = await searchYouTube(query);
      setResults(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setLoading(false);
    }
  }

  function handleResultSelect(videoId: string) {
    setQuery("");
    setResults([]);
    props.onSelect(videoId);
  }

  return (
    <div className="wp-card wp-animate-in" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14 }}>
        <Search size={16} color="var(--accent)" />
        <span>Search YouTube</span>
      </div>

      {!configured && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: 10,
            borderRadius: "var(--radius-md)",
            background: "var(--warning-light)",
            border: "1px solid var(--warning)",
            fontSize: 12.5,
            color: "#92400e",
          }}
        >
          <span style={{ fontSize: 16 }}>⚠</span>
          <span>Set <code>VITE_YOUTUBE_API_KEY</code> to enable search</span>
        </div>
      )}

      <div style={{ display: "flex", gap: "var(--space-2)" }}>
        <input
          className="wp-input"
          placeholder={props.placeholder ?? "Search YouTube…"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSearch();
            }
          }}
        />
        <button
          type="button"
          className="wp-btn wp-btn-primary"
          disabled={loading || !configured || !query.trim()}
          onClick={handleSearch}
        >
          {loading ? <span className="wp-btn--loading"></span> : <Search size={14} />}
          <span>{loading ? "Searching…" : "Search"}</span>
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: 10,
            borderRadius: "var(--radius-md)",
            background: "var(--danger-light)",
            color: "var(--danger)",
            fontSize: 12.5,
            border: "1px solid rgba(220, 38, 38, 0.3)",
          }}
        >
          {error}
        </div>
      )}

      {results.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(155px, 1fr))",
            gap: "var(--space-2)",
          }}
        >
          {results.map((video) => (
            <button
              key={video.id}
              type="button"
              onClick={() => handleResultSelect(video.id)}
              style={{
                textAlign: "left",
                padding: 0,
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
                border: "1px solid var(--border-subtle)",
                background: "var(--bg-tertiary)",
                cursor: "pointer",
                transition: "transform var(--transition-fast), border-color var(--transition-fast)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", overflow: "hidden" }}>
                <img
                  src={video.thumbnail}
                  alt={video.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "rgba(0,0,0,0.35)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: 0,
                    transition: "opacity 0.15s ease",
                  }}
                >
                  <PlayCircle size={28} color="#fff" />
                </div>
              </div>
              <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    color: "var(--text-primary)",
                  }}
                >
                  {video.title}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{video.channelTitle}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {results.length === 0 && !loading && query.trim() && !error && (
        <div className="wp-empty" style={{ padding: "var(--space-4)", maxHeight: "none" }}>
          <span className="wp-empty__icon">🔍</span>
          <p className="wp-empty__desc">No videos found. Try a different search.</p>
        </div>
      )}
    </div>
  );
}
