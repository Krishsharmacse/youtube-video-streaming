import type { ChatMessageDTO } from "@watchparty/shared";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data.error?.message ?? `Request failed (${res.status})`);
  }
  return data;
}

export interface GuestAuthResponse {
  userId: string;
  username: string;
  token: string;
}

export interface CreateRoomResponse {
  roomId: string;
  roomCode: string;
  hostUserId: string;
  username: string;
  title: string;
  videoId: string;
  token: string;
}

export interface RoomSummaryResponse {
  roomId: string;
  roomCode: string;
  title: string;
  allowRequests: boolean;
  participantCount: number;
  videoId: string;
}

export function authenticateGuest(username: string, userId?: string): Promise<GuestAuthResponse> {
  return requestJson<GuestAuthResponse>("/api/auth/guest", {
    method: "POST",
    body: JSON.stringify({ username, userId }),
  });
}

export function createRoom(input: {
  username: string;
  userId?: string;
  title?: string;
  videoUrlOrId?: string;
  allowRequests?: boolean;
}): Promise<CreateRoomResponse> {
  return requestJson<CreateRoomResponse>("/api/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getRoomSummary(roomCode: string): Promise<RoomSummaryResponse> {
  return requestJson<RoomSummaryResponse>(`/api/rooms/${encodeURIComponent(roomCode)}`);
}

export async function getRoomMessages(roomId: string): Promise<ChatMessageDTO[]> {
  const res = await requestJson<{ messages: ChatMessageDTO[] }>(
    `/api/rooms/${encodeURIComponent(roomId)}/messages`,
  );
  return res.messages;
}
