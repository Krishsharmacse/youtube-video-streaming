export declare const RedisKeys: {
    readonly roomMeta: (roomId: string) => string;
    readonly roomCodeIndex: (roomCode: string) => string;
    readonly roomState: (roomId: string) => string;
    readonly roomParticipants: (roomId: string) => string;
    readonly roomBanned: (roomId: string) => string;
    readonly roomRequests: (roomId: string) => string;
    readonly socketRateLimit: (socketId: string) => string;
    readonly socketSession: (socketId: string) => string;
    /** Pub/Sub channel used by workers to push notifications back to WS gateways */
    readonly workerNotifyChannel: "watchparty:worker:notify";
};
export type WorkerNotifyMessage = {
    event: "request_expired";
    roomId: string;
    requestId: string;
    requesterId: string;
} | {
    event: "host_auto_transferred";
    roomId: string;
    previousHostId: string;
    newHostId: string;
    newHostUsername: string;
} | {
    event: "room_closed";
    roomId: string;
    reason: string;
};
//# sourceMappingURL=redisKeys.d.ts.map