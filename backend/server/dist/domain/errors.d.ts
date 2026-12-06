import type { AckError } from "@watchparty/shared";
export declare class AppError extends Error {
    readonly code: AckError["code"];
    readonly statusCode: number;
    constructor(code: AckError["code"], message: string);
    toAckError(): AckError;
}
//# sourceMappingURL=errors.d.ts.map