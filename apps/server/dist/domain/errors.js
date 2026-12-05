const STATUS_BY_CODE = {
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
    code;
    statusCode;
    constructor(code, message) {
        super(message);
        this.name = "AppError";
        this.code = code;
        this.statusCode = STATUS_BY_CODE[code] ?? 500;
    }
    toAckError() {
        return {
            code: this.code,
            message: this.message,
        };
    }
}
//# sourceMappingURL=errors.js.map