import type { ChatMessageDTO } from "@watchparty/shared";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "";

export function getDeviceId(): string {
  let id = localStorage.getItem("wp_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("wp_device_id", id);
  }
  return id;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-device-id": getDeviceId(),
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: (T & { error?: { message?: string } }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { error?: { message?: string } };
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new Error(
      data?.error?.message ??
        (res.status >= 502
          ? `Backend server unreachable (HTTP ${res.status}). Make sure npm run dev:server is running.`
          : `Request failed (${res.status})`),
    );
  }
  if (!data) {
    throw new Error("Empty response from server");
  }
  return data;
}

export interface AuthResponse {
  userId: string;
  username: string;
  email?: string;
  token: string;
}

export interface Login2FAChallenge {
  requires2FA: true;
  challengeId: string;
  message: string;
}

export interface CreateRoomResponse {
  roomId: string;
  roomCode: string;
  hostUserId: string;
  username: string;
  title: string;
  videoId: string;
}

export interface RoomSummaryResponse {
  roomId: string;
  roomCode: string;
  title: string;
  allowRequests: boolean;
  participantCount: number;
  videoId: string;
}

export function registerUser(input: {
  username: string;
  email: string;
  password: string;
}): Promise<Login2FAChallenge> {
  return requestJson<Login2FAChallenge>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function loginUser(input: {
  email: string;
  password: string;
}): Promise<Login2FAChallenge> {
  return requestJson<Login2FAChallenge>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function verify2FA(input: {
  challengeId: string;
  otp: string;
}): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/api/auth/verify-2fa", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function authenticateGuest(username: string, userId?: string): Promise<AuthResponse> {
  return requestJson<AuthResponse>("/api/auth/guest", {
    method: "POST",
    body: JSON.stringify({ username, userId }),
  });
}

export function createRoom(
  token: string,
  input: {
    title?: string;
    videoUrlOrId?: string;
    allowRequests?: boolean;
  },
): Promise<CreateRoomResponse> {
  return requestJson<CreateRoomResponse>("/api/rooms", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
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
