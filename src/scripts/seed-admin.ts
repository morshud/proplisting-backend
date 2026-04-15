import "dotenv/config";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";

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

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function main() {
  const databaseUrl = requiredEnv("DATABASE_URL");
  const adminEmailRaw = requiredEnv("ADMIN_EMAIL");
  const adminPassword = requiredEnv("ADMIN_PASSWORD");
  const adminName = (process.env.ADMIN_NAME ?? "Admin").trim() || "Admin";

  const adminEmail = adminEmailRaw.trim().toLowerCase();

  if (adminPassword.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters");
  }

  const ssl = getDatabaseSslOption(databaseUrl);
  const pool = new Pool({
    connectionString: databaseUrl,
    ...(ssl ? { ssl } : null),
  });

  const client = await pool.connect();
  try {
    const existing = await client.query<{ id: string; role: "admin" | "user" }>(
      "select id, role from users where email = $1",
      [adminEmail],
    );

    const row = existing.rows[0];

    if (row) {
      if (row.role !== "admin") {
        await client.query("update users set role = 'admin' where id = $1", [row.id]);
        console.log(`Updated user role to admin: ${adminEmail}`);
      } else {
        console.log(`Admin already exists: ${adminEmail}`);
      }
      return;
    }

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(adminPassword, 12);

    await client.query(
      "insert into users (id, email, name, password_hash, role) values ($1, $2, $3, $4, 'admin')",
      [id, adminEmail, adminName, passwordHash],
    );

    console.log(`Seeded admin user: ${adminEmail}`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
