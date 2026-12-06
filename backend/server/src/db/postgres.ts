import { Pool, type QueryResult, type QueryResultRow } from "pg";

export class PostgresClient {
  public readonly pool: Pool;

  constructor(connectionString: string) {
    const needsSsl =
      connectionString.includes("sslmode=require") || connectionString.includes("supabase.com");
    let finalUrl = connectionString;
    let ssl: { rejectUnauthorized: boolean } | undefined;
    if (needsSsl) {
      const url = new URL(connectionString);
      url.searchParams.delete("sslmode");
      finalUrl = url.toString();
      ssl = { rejectUnauthorized: false };
    }
    this.pool = new Pool({
      connectionString: finalUrl,
      ssl,
      max: 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  public async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  public async ping(): Promise<boolean> {
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}
