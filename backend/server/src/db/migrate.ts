import dotenv from "dotenv";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../../.env") });
dotenv.config();

function buildPgConfig(connectionString: string) {
  const needsSsl =
    connectionString.includes("sslmode=require") || connectionString.includes("supabase.com");
  if (!needsSsl) return { connectionString };
  const url = new URL(connectionString);
  url.searchParams.delete("sslmode");
  return { connectionString: url.toString(), ssl: { rejectUnauthorized: false } };
}

async function ensureDatabaseExists(databaseUrl: string): Promise<void> {
  const pgConfig = buildPgConfig(databaseUrl);
  const client = new Client(pgConfig);
  try {
    await client.connect();
    await client.end();
  } catch (err) {
    const pgErr = err as { code?: string };
    if (pgErr.code !== "3D000") {
      throw err;
    }

    const url = new URL(databaseUrl);
    const targetDb = url.pathname.replace(/^\//, "");
    if (!targetDb || !/^[a-zA-Z0-9_]+$/.test(targetDb)) {
      throw new Error(`Cannot auto-create database with unsafe name: ${targetDb}`);
    }

    url.pathname = "/postgres";
    url.searchParams.delete("sslmode");
    const adminClient = new Client({ connectionString: url.toString(), ssl: pgConfig.ssl });
    await adminClient.connect();
    try {
      await adminClient.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`[migrate] created database "${targetDb}"`);
    } finally {
      await adminClient.end();
    }
  }
}

async function runMigrations(): Promise<void> {
  const databaseUrl =
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/watchparty";

  await ensureDatabaseExists(databaseUrl);

  const client = new Client(buildPgConfig(databaseUrl));
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const migrationsDir = path.resolve(__dirname, "../../../db/migrations");
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const existing = await client.query(
        "SELECT 1 FROM schema_migrations WHERE filename = $1",
        [file],
      );
      if (existing.rows.length > 0) {
        console.log(`[migrate] skipping already applied: ${file}`);
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
        await client.query("COMMIT");
        console.log(`[migrate] applied: ${file}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

runMigrations().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
