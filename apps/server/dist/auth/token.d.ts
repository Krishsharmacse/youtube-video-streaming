export interface SessionTokenPayload {
    userId: string;
    username: string;
}
export declare class TokenService {
    private readonly secret;
    constructor(secret: string);
    signSession(payload: SessionTokenPayload): string;
    verifySession(token: string): SessionTokenPayload;
}
//# sourceMappingURL=token.d.ts.map