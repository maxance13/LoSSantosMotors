import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

export interface Transaction {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
  exec(sql: string): Promise<unknown>;
}
export interface Database extends Transaction {
  transaction<T>(work: (t: Transaction) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export async function connect(dir: string): Promise<Database> {
  const url = process.env.DATABASE_URL;
  const schema = fs.readFileSync("src/schema.sql", "utf8");
  if (!url) {
    if (process.env.RENDER_EXTERNAL_URL)
      throw Error("DATABASE_URL requise sur Render");
    const local = await PGlite.create(dir + "/pg");
    await local.exec(schema);
    return local;
  }
  const connection = new URL(url);
  // Never let URL parameters replace certificate verification.
  for (const k of [
    "sslmode",
    "ssl",
    "sslcert",
    "sslkey",
    "sslrootcert",
    "channel_binding",
  ])
    connection.searchParams.delete(k);
  const pool = new Pool({
    connectionString: connection.href,
    ssl: { rejectUnauthorized: true },
    max: 5,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 20000,
    application_name: "los-santos-motors",
    statement_timeout: 20000,
  });
  pool.on("error", () => console.error("Connexion PostgreSQL interrompue"));
  const db: Database = {
    query: (sql, p) => pool.query(sql, p),
    exec: (sql) => pool.query(sql),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const value = await work({
          query: (sql, p) => client.query(sql, p),
          exec: (sql) => client.query(sql),
        });
        await client.query("COMMIT");
        return value;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
  // Provision schema only on a fresh instance. Later migrations are explicit.
  if (
    !(await db.query("SELECT to_regclass('public.vehicles') AS catalog"))
      .rows[0].catalog
  ) {
    await db.transaction(async (t) => {
      await t.exec(schema);
    });
  }
  return db;
}
