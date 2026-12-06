import {
  type AckResponse,
  type AssignableRole,
  type ChangeRequestDTO,
  type ChatMessageDTO,
  type ParticipantDTO,
  type PlaybackStateDTO,
  type RequestActionType,
  type RequestDecision,
  type RoomRole,
  type RoomSnapshotDTO,
  WS_EVENTS,
} from "@watchparty/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Socket, io } from "socket.io-client";
import { getDeviceId, getRoomMessages } from "../lib/api.ts";

const WS_URL = (import.meta.env.VITE_WS_URL as string | undefined) ?? "";

export interface ReactionEvent {
  id: string;
  userId: string;
  username: string;
  emoji: string;
  sentAtMs: number;
}

export function useWatchPartySocket(params: {
  token: string;
  roomCode: string;
  username: string;
}) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<RoomSnapshotDTO | null>(null);
  const [playback, setPlayback] = useState<PlaybackStateDTO | null>(null);
  const [participants, setParticipants] = useState<ParticipantDTO[]>([]);
  const [pendingRequests, setPendingRequests] = useState<ChangeRequestDTO[]>([]);
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [kickedReason, setKickedReason] = useState<string | null>(null);

  const selfRole: RoomRole =
    participants.find((p) => p.userId === snapshot?.selfUserId)?.role ??
    snapshot?.selfRole ??
    "PARTICIPANT";

  useEffect(() => {
    const socket = io(WS_URL || undefined, {
      auth: { token: params.token, deviceId: getDeviceId() },
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    const sendPing = () => {
      socket.emit(WS_EVENTS.PING_SYNC, { clientSendMs: Date.now() });
    };

    socket.on("connect", () => {
      setConnected(true);
      setErrorMsg(null);
      sendPing();

      socket.emit(
        WS_EVENTS.JOIN_ROOM,
        { roomCode: params.roomCode, username: params.username },
        (res: AckResponse<RoomSnapshotDTO>) => {
          if (!res.ok) {
            setErrorMsg(res.error.message);
            return;
          }
          if (res.data) {
            setSnapshot(res.data);
            setPlayback(res.data.playback);
            setParticipants(res.data.participants);
            setPendingRequests(res.data.pendingRequests);
            void getRoomMessages(res.data.roomId)
              .then(setMessages)
              .catch(() => undefined);
          }
        },
      );
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on(WS_EVENTS.PONG_SYNC, (pong: { clientSendMs: number; serverNowMs: number }) => {
      const recvMs = Date.now();
      const offset = pong.serverNowMs - (pong.clientSendMs + recvMs) / 2;
      setClockOffsetMs(offset);
    });

    socket.on(WS_EVENTS.SYNC_STATE, (state: PlaybackStateDTO) => {
      setPlayback((prev) => (!prev || state.version >= prev.version ? state : prev));
    });

    socket.on(WS_EVENTS.USER_JOINED, (ev: { participants: ParticipantDTO[] }) => {
      setParticipants(ev.participants);
    });

    socket.on(WS_EVENTS.USER_LEFT, (ev: { participants: ParticipantDTO[] }) => {
      setParticipants(ev.participants);
    });

    socket.on(WS_EVENTS.ROLE_ASSIGNED, (ev: { participants: ParticipantDTO[] }) => {
      setParticipants(ev.participants);
    });

    socket.on(WS_EVENTS.PARTICIPANT_REMOVED, (ev: { participants: ParticipantDTO[] }) => {
      setParticipants(ev.participants);
    });

    socket.on(
      WS_EVENTS.HOST_TRANSFERRED,
      (ev: { newHostId: string; participants?: ParticipantDTO[] }) => {
        if (ev.participants) {
          setParticipants(ev.participants);
        }
        setSnapshot((prev) => (prev ? { ...prev, hostUserId: ev.newHostId } : prev));
      },
    );

    socket.on(WS_EVENTS.KICKED, (ev: { reason: string }) => {
      setKickedReason(ev.reason || "You were removed from the room");
    });

    socket.on(WS_EVENTS.ROOM_CLOSED, (ev: { reason: string }) => {
      setKickedReason(`Room closed: ${ev.reason}`);
    });

    socket.on(WS_EVENTS.CHANGE_REQUESTED, (req: ChangeRequestDTO) => {
      setPendingRequests((prev) => [req, ...prev.filter((r) => r.requestId !== req.requestId)]);
    });

    socket.on(WS_EVENTS.REQUEST_REVIEWED, (ev: { requestId: string }) => {
      setPendingRequests((prev) => prev.filter((r) => r.requestId !== ev.requestId));
    });

    socket.on(WS_EVENTS.CHAT_MESSAGE_RECEIVED, (msg: ChatMessageDTO) => {
      setMessages((prev) => [...prev.slice(-99), msg]);
    });

    socket.on(
      WS_EVENTS.REACTION_RECEIVED,
      (ev: { userId: string; username: string; emoji: string; sentAtMs: number }) => {
        const id = `${ev.userId}-${ev.sentAtMs}-${Math.random()}`;
        setReactions((prev) => [...prev.slice(-15), { ...ev, id }]);
        setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== id));
        }, 3000);
      },
    );

    socket.on(WS_EVENTS.ERROR_EVENT, (err: { message: string }) => {
      setErrorMsg(err.message);
    });

    const pingInterval = setInterval(sendPing, 30_000);
    return () => {
      clearInterval(pingInterval);
      socket.disconnect();
    };
  }, [params.token, params.roomCode, params.username]);

  const emitWithAck = useCallback(<T,>(event: string, payload: unknown): Promise<T> => {
    return new Promise((resolve, reject) => {
      const socket = socketRef.current;
      if (!socket) {
        reject(new Error("Socket not connected"));
        return;
      }
      socket.emit(event, payload, (res: AckResponse<T>) => {
        if (!res.ok) {
          setErrorMsg(res.error.message);
          reject(new Error(res.error.message));
          return;
        }
        resolve(res.data as T);
      });
    });
  }, []);

  const roomId = snapshot?.roomId ?? "";
  const roomIdRef = useRef(roomId);
  roomIdRef.current = roomId;

  const emitRoomEvent = useCallback(
    <T,>(event: string, buildPayload: (rid: string) => Record<string, unknown>): Promise<T> => {
      const rid = roomIdRef.current;
      if (!rid) {
        return Promise.resolve(undefined as T);
      }
      return emitWithAck<T>(event, buildPayload(rid));
    },
    [emitWithAck],
  );

  return {
    connected,
    snapshot,
    playback,
    participants,
    pendingRequests,
    messages,
    reactions,
    clockOffsetMs,
    selfRole,
    errorMsg,
    clearError: () => setErrorMsg(null),
    kickedReason,
    play: (time?: number) => emitRoomEvent(WS_EVENTS.PLAY, (rid) => ({ roomId: rid, time })),
    pause: (time: number) => emitRoomEvent(WS_EVENTS.PAUSE, (rid) => ({ roomId: rid, time })),
    seek: (time: number) => emitRoomEvent(WS_EVENTS.SEEK, (rid) => ({ roomId: rid, time })),
    setSpeed: (rate: number) => emitRoomEvent(WS_EVENTS.SET_SPEED, (rid) => ({ roomId: rid, rate })),
    changeVideo: (videoId: string) =>
      emitRoomEvent(WS_EVENTS.CHANGE_VIDEO, (rid) => ({ roomId: rid, videoId })),
    assignRole: (userId: string, role: AssignableRole) =>
      emitRoomEvent(WS_EVENTS.ASSIGN_ROLE, (rid) => ({ roomId: rid, userId, role })),
    removeParticipant: (userId: string) =>
      emitRoomEvent(WS_EVENTS.REMOVE_PARTICIPANT, (rid) => ({ roomId: rid, userId })),
    transferHost: (targetUserId: string) =>
      emitRoomEvent(WS_EVENTS.TRANSFER_HOST, (rid) => ({ roomId: rid, targetUserId })),
    requestChange: (
      actionType: RequestActionType,
      payload: { time?: number; videoId?: string },
    ) => emitRoomEvent(WS_EVENTS.REQUEST_CHANGE, (rid) => ({ roomId: rid, actionType, payload })),
    reviewRequest: (requestId: string, decision: RequestDecision) =>
      emitRoomEvent(WS_EVENTS.REVIEW_REQUEST, (rid) => ({ roomId: rid, requestId, decision })),
    sendChat: (body: string) => emitRoomEvent(WS_EVENTS.CHAT_MESSAGE, (rid) => ({ roomId: rid, body })),
    sendReaction: (emoji: string) =>
      emitRoomEvent(WS_EVENTS.REACTION, (rid) => ({ roomId: rid, emoji })),
    leaveRoom: () => emitRoomEvent(WS_EVENTS.LEAVE_ROOM, (rid) => ({ roomId: rid })),
  };
}
