import type { Redis } from "ioredis";
import type { TokenService } from "../auth/token.js";
import type { PostgresClient } from "../db/postgres.js";
import type { EmailService } from "./EmailService.js";
export interface AuthResult {
    userId: string;
    username: string;
    email: string;
    token: string;
}
export interface Login2FAChallenge {
    requires2FA: true;
    challengeId: string;
    message: string;
}
export declare class AuthService {
    private readonly pg;
    private readonly redis;
    private readonly tokenService;
    private readonly emailService;
    constructor(pg: PostgresClient, redis: Redis, tokenService: TokenService, emailService: EmailService);
    register(input: {
        username: string;
        email: string;
        password: string;
    }): Promise<AuthResult>;
    login(input: {
        email: string;
        password: string;
    }): Promise<Login2FAChallenge>;
    verify2FA(input: {
        challengeId: string;
        otp: string;
    }): Promise<AuthResult>;
}
//# sourceMappingURL=AuthService.d.ts.map