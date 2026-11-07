import { Pool } from "pg";

// Konfigurasi koneksi pool PostgreSQL
const connectionString =
  process.env.DATABASE_URL ||
  "postgresql://servicehub_user:servicehub_secure_pass@localhost:5432/servicehub_db";

export const db = new Pool({
  connectionString,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Helper eksekusi query aman
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const start = Date.now();
  try {
    const res = await db.query(text, params);
    return res.rows as T[];
  } catch (error: any) {
    console.error(`[DB Error] Query gagal: ${text.slice(0, 80)}...`, error.message);
    throw error;
  }
}
