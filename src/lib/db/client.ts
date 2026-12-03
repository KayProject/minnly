import "server-only";
import postgres from "postgres";

let sql: postgres.Sql | null = null;

/** One pooled connection per server instance. Works with local Postgres and Neon's pooled URL. */
export function db() {
  if (!sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    sql = postgres(url, { max: 5, idle_timeout: 20, ssl: url.includes("localhost") ? false : "require" });
  }
  return sql;
}
