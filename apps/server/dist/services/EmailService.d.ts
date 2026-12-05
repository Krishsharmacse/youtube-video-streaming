import type { ServerEnv } from "../config/env.js";
export declare class EmailService {
    private readonly transporter;
    private readonly from;
    constructor(env: Pick<ServerEnv, "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASS" | "SMTP_FROM">);
    send2FACode(toEmail: string, username: string, otp: string): Promise<void>;
}
//# sourceMappingURL=EmailService.d.ts.map