import "dotenv/config";
import { Pool } from "pg";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

function getDatabaseSslOption(databaseUrl: string) {
  // Supabase-hosted Postgres requires SSL.
  // Keep this narrowly-scoped to avoid breaking local databases.
  try {
    const url = new URL(databaseUrl);
    if (url.hostname.endsWith(".supabase.co")) {
      return { rejectUnauthorized: true };
    }
  } catch {
    // Ignore URL parsing errors and fall back to default.
  }
  return undefined;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required");
  }

  const migrationsDir = fileURLToPath(new URL("../../sql/migrations", import.meta.url));
  const ssl = getDatabaseSslOption(databaseUrl);

  const pool = new Pool({
    connectionString: databaseUrl,
    ...(ssl ? { ssl } : null),
  });

  const client = await pool.connect();
  try {
    await client.query(
      "create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())",
    );

    const appliedRes = await client.query<{ id: string }>("select id from schema_migrations");
    const applied = new Set(appliedRes.rows.map((r: { id: string }) => r.id));

    const dirEntries = await fs.readdir(migrationsDir, { withFileTypes: true });
    const migrationFiles = dirEntries
      .filter((e) => e.isFile() && e.name.endsWith(".sql"))
      .map((e) => e.name)
      .sort();

    let appliedCount = 0;

    for (const file of migrationFiles) {
      if (applied.has(file)) continue;

      const fullPath = path.join(migrationsDir, file);
      const sql = await fs.readFile(fullPath, "utf8");
      if (!sql.trim()) {
        throw new Error(`Migration ${file} is empty`);
      }

      console.log(`Applying ${file}...`);

      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (id) values ($1)", [file]);
        await client.query("commit");
        appliedCount += 1;
      } catch (err) {
        await client.query("rollback");
        throw err;
      }
    }

    if (appliedCount === 0) {
      console.log("No migrations to apply");
    } else {
      console.log(`Applied ${appliedCount} migration(s)`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
