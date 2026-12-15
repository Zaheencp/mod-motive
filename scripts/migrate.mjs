import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

async function migrate() {
  // Per Neon best practices, schema migrations use the direct/unpooled URL.
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL_UNPOOLED (or DATABASE_URL) is not set. Run `neon deploy` or pass --env-file=.env.local."
    );
  }

  const schemaPath = path.resolve(process.cwd(), "db/schema.sql");
  const sql = fs.readFileSync(schemaPath, "utf8");

  const requiresSsl =
    connectionString.includes("sslmode=require") ||
    connectionString.includes("neon.tech");

  const client = new Client({
    connectionString,
    ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
  });

  await client.connect();
  try {
    await client.query(sql);
    const tables = await client.query(
      `SELECT tablename
       FROM pg_tables
       WHERE schemaname = 'public'
       ORDER BY tablename ASC`
    );
    console.log(
      "Applied db/schema.sql successfully. Public tables:",
      tables.rows.map((r) => r.tablename).join(", ")
    );
  } finally {
    await client.end();
  }
}

migrate().catch((err) => {
  console.error("Schema migration failed:", err);
  process.exit(1);
});
