export const RedisKeys = {
    roomMeta: (roomId) => `room:${roomId}:meta`,
    roomCodeIndex: (roomCode) => `room:code:${roomCode.toUpperCase()}`,
    roomState: (roomId) => `room:${roomId}:state`,
    roomParticipants: (roomId) => `room:${roomId}:participants`,
    roomBanned: (roomId) => `room:${roomId}:banned`,
    roomRequests: (roomId) => `room:${roomId}:requests`,
    socketRateLimit: (socketId) => `ratelimit:ws:${socketId}`,
    socketSession: (socketId) => `socket:session:${socketId}`,
    /** Pub/Sub channel used by workers to push notifications back to WS gateways */
    workerNotifyChannel: "watchparty:worker:notify",
};
//# sourceMappingURL=redisKeys.js.map