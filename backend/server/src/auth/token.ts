import jwt from "jsonwebtoken";
import { AppError } from "../domain/errors.js";

export interface SessionTokenPayload {
  userId: string;
  username: string;
}

export class TokenService {
  constructor(private readonly secret: string) {}

  public signSession(payload: SessionTokenPayload): string {
    return jwt.sign(payload, this.secret, {
      expiresIn: "24h",
      issuer: "watchparty-gateway",
    });
  }

  public verifySession(token: string): SessionTokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret, {
        issuer: "watchparty-gateway",
      }) as SessionTokenPayload;
      if (!decoded?.userId || !decoded?.username) {
        throw new AppError("UNAUTHORIZED", "Invalid session token claims");
      }
      return { userId: decoded.userId, username: decoded.username };
    } catch {
      throw new AppError("UNAUTHORIZED", "Invalid or expired session token");
    }
  }
}
