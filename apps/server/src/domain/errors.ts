import type { AckError } from "@watchparty/shared";

const STATUS_BY_CODE: Record<AckError["code"], number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  BANNED: 403,
  ROOM_FULL: 409,
  RATE_LIMITED: 429,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

export class AppError extends Error {
  public readonly code: AckError["code"];
  public readonly statusCode: number;

  constructor(code: AckError["code"], message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = STATUS_BY_CODE[code] ?? 500;
  }

  public toAckError(): AckError {
    return {
      code: this.code,
      message: this.message,
    };
  }
}
