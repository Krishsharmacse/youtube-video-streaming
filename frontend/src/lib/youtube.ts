export interface YouTubeSearchResult {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
}

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";

function getApiKey(): string | undefined {
  return (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim();
}

export function isYouTubeSearchConfigured(): boolean {
  return Boolean(getApiKey());
}

export async function searchYouTube(
  query: string,
  maxResults: number = 8,
): Promise<YouTubeSearchResult[]> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(
      "YouTube API key not configured. Set VITE_YOUTUBE_API_KEY to enable video search.",
    );
  }

  const url = `${YOUTUBE_API_BASE}/search?part=snippet&type=video&maxResults=${Math.max(
    1,
    Math.min(25, maxResults),
  )}&q=${encodeURIComponent(query.trim())}&key=${apiKey}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`YouTube search failed (${res.status})${detail ? `: ${detail}` : ""}`);
  }

  const data = await res.json();
  const items = data.items ?? [];

  return items.map((item: any) => ({
    id: item.id.videoId,
    title: item.snippet.title,
    channelTitle: item.snippet.channelTitle,
    thumbnail:
      item.snippet.thumbnails?.medium?.url ??
      item.snippet.thumbnails?.default?.url ??
      `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`,
  }));
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const url = new URL(trimmed);
    if (url.hostname === "youtu.be") {
      const id = url.pathname.slice(1).split("/")[0] ?? "";
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.endsWith("youtube.com")) {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split("/").filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
      if (embedIdx !== -1) {
        const id = parts[embedIdx + 1] ?? "";
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}
