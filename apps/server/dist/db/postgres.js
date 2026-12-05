import { Pool } from "pg";
export class PostgresClient {
    pool;
    constructor(connectionString) {
        this.pool = new Pool({
            connectionString,
            max: 20,
            idleTimeoutMillis: 30_000,
            connectionTimeoutMillis: 5_000,
        });
    }
    async query(text, params) {
        return this.pool.query(text, params);
    }
    async ping() {
        try {
            await this.pool.query("SELECT 1");
            return true;
        }
        catch {
            return false;
        }
    }
    async close() {
        await this.pool.end();
    }
}
//# sourceMappingURL=postgres.js.map