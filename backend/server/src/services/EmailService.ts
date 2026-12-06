import nodemailer, { type Transporter } from "nodemailer";
import type { ServerEnv } from "../config/env.js";

export class EmailService {
  private readonly transporter: Transporter | null;
  private readonly from: string;

  constructor(env: Pick<ServerEnv, "SMTP_HOST" | "SMTP_PORT" | "SMTP_USER" | "SMTP_PASS" | "SMTP_FROM">) {
    this.from = env.SMTP_FROM;
    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      });
    } else {
      this.transporter = null;
    }
  }

  public async verifyConnection(): Promise<void> {
    if (!this.transporter) {
      console.log("[email] SMTP not configured; 2FA OTP codes will be logged to console");
      return;
    }
    try {
      await this.transporter.verify();
      console.log("[email] SMTP transporter verified and ready");
    } catch (err) {
      console.error("[email] SMTP verification failed:", err instanceof Error ? err.message : err);
    }
  }

  public async send2FACode(toEmail: string, username: string, otp: string): Promise<void> {
    if (!this.transporter) {
      console.log(`[2FA-DEV] Email to ${toEmail} (${username}) -> Verification Code: ${otp}`);
      return;
    }

    try {
      await this.transporter.sendMail({
        from: this.from,
        to: toEmail,
        subject: "Your WatchParty 2FA Verification Code",
        text: `Hi ${username},\n\nYour WatchParty verification code is: ${otp}\n\nThis code expires in 5 minutes.`,
        html: `<p>Hi <strong>${username}</strong>,</p><p>Your WatchParty verification code is: <strong style="font-size:20px;letter-spacing:2px;">${otp}</strong></p><p>This code expires in 5 minutes.</p>`,
      });
    } catch (err) {
      console.error("[email] failed to send 2FA email:", err instanceof Error ? err.message : err);
      throw err;
    }
  }
}
