import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://postgres:admin123@localhost:5432/sipenyet?schema=public",
  max: 10,
  idleTimeoutMillis: 30000,
});
