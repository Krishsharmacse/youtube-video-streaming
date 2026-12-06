import nodemailer from "nodemailer";
export class EmailService {
    transporter;
    from;
    constructor(env) {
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
        }
        else {
            this.transporter = null;
        }
    }
    async send2FACode(toEmail, username, otp) {
        if (!this.transporter) {
            console.log(`[2FA-DEV] Email to ${toEmail} (${username}) -> Verification Code: ${otp}`);
            return;
        }
        await this.transporter.sendMail({
            from: this.from,
            to: toEmail,
            subject: "Your WatchParty 2FA Verification Code",
            text: `Hi ${username},\n\nYour WatchParty verification code is: ${otp}\n\nThis code expires in 5 minutes.`,
            html: `<p>Hi <strong>${username}</strong>,</p><p>Your WatchParty verification code is: <strong style="font-size:20px;letter-spacing:2px;">${otp}</strong></p><p>This code expires in 5 minutes.</p>`,
        });
    }
}
//# sourceMappingURL=EmailService.js.map