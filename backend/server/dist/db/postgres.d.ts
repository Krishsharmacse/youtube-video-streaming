import { Pool, type QueryResult, type QueryResultRow } from "pg";
export declare class PostgresClient {
    readonly pool: Pool;
    constructor(connectionString: string);
    query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
    ping(): Promise<boolean>;
    close(): Promise<void>;
}
//# sourceMappingURL=postgres.d.ts.map