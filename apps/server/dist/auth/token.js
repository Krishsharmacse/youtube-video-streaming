import jwt from "jsonwebtoken";
import { AppError } from "../domain/errors.js";
export class TokenService {
    secret;
    constructor(secret) {
        this.secret = secret;
    }
    signSession(payload) {
        return jwt.sign(payload, this.secret, {
            expiresIn: "24h",
            issuer: "watchparty-gateway",
        });
    }
    verifySession(token) {
        try {
            const decoded = jwt.verify(token, this.secret, {
                issuer: "watchparty-gateway",
            });
            if (!decoded?.userId || !decoded?.username) {
                throw new AppError("UNAUTHORIZED", "Invalid session token claims");
            }
            return { userId: decoded.userId, username: decoded.username };
        }
        catch {
            throw new AppError("UNAUTHORIZED", "Invalid or expired session token");
        }
    }
}
//# sourceMappingURL=token.js.map