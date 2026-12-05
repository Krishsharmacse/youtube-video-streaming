export const RedisKeys = {
  roomMeta: (roomId: string) => `room:${roomId}:meta`,
  roomCodeIndex: (roomCode: string) => `room:code:${roomCode.toUpperCase()}`,
  roomState: (roomId: string) => `room:${roomId}:state`,
  roomParticipants: (roomId: string) => `room:${roomId}:participants`,
  roomBanned: (roomId: string) => `room:${roomId}:banned`,
  roomRequests: (roomId: string) => `room:${roomId}:requests`,
  socketRateLimit: (socketId: string) => `ratelimit:ws:${socketId}`,
  socketSession: (socketId: string) => `socket:session:${socketId}`,
  /** Pub/Sub channel used by workers to push notifications back to WS gateways */
  workerNotifyChannel: "watchparty:worker:notify",
} as const;

export type WorkerNotifyMessage =
  | {
      event: "request_expired";
      roomId: string;
      requestId: string;
      requesterId: string;
    }
  | {
      event: "host_auto_transferred";
      roomId: string;
      previousHostId: string;
      newHostId: string;
      newHostUsername: string;
    }
  | {
      event: "room_closed";
      roomId: string;
      reason: string;
    };
