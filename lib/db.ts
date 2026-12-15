import { parseEnv } from "@neon/env";
import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";
import neonConfig from "@/neon";

declare global {
  var __pgPool: Pool | undefined;
}

function getPoolMaxConnections(): number {
  const configured = Number(process.env.PG_POOL_MAX);
  if (Number.isInteger(configured) && configured >= 1 && configured <= 20) {
    return configured;
  }
  // Keep pool conservative in serverless environments like Vercel
  return process.env.VERCEL ? 3 : 5;
}

function createPool(): Pool {
  // Uses Neon's pooled connection string (DATABASE_URL) validated against neon.ts
  const { postgres } = parseEnv(neonConfig, ["DATABASE_URL"]);
  const connectionString = postgres.databaseUrl;

  const requiresSsl =
    connectionString.includes("sslmode=require") ||
    connectionString.includes("sslmode=verify-full") ||
    connectionString.includes("neon.tech") ||
    connectionString.includes("supabase.co") ||
    process.env.PGSSLMODE === "require";

  const pool = new Pool({
    connectionString,
    max: getPoolMaxConnections(),
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
    ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
  });

  pool.on("error", (error) => {
    console.error("Unexpected PostgreSQL pool error:", error);
  });

  return pool;
}

export function getPool(): Pool {
  if (!globalThis.__pgPool) {
    globalThis.__pgPool = createPool();
  }
  return globalThis.__pgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

/**
 * Executes a callback inside an explicit PostgreSQL transaction
 * (`BEGIN` ... `COMMIT` / `ROLLBACK`), always releasing the client.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback failures so original error surfaces.
    }
    throw error;
  } finally {
    client.release();
  }
}
