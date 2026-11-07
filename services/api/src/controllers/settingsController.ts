import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { settingsUpdateSchema } from "../validators/index.ts";

export async function getPublicSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await query(`SELECT key, value FROM business_settings`);
    const settingsMap: Record<string, any> = {};
    for (const row of rows) {
      settingsMap[row.key] = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
    }
    res.json({
      success: true,
      data: {
        timezone: settingsMap.timezone || "Asia/Jakarta",
        slotIntervalMinutes: settingsMap.slot_interval_minutes || 30,
        bufferMinutes: settingsMap.buffer_minutes || 15,
        maxBookingHorizonDays: settingsMap.max_booking_horizon_days || 30,
        cancellationCutoffHours: settingsMap.cancellation_cutoff_hours || 2,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await query(`SELECT * FROM business_settings ORDER BY key ASC`);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

export async function updateSetting(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = settingsUpdateSchema.parse(req.body);
    const rows = await query(
      `INSERT INTO business_settings (key, value, description, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           description = COALESCE(EXCLUDED.description, business_settings.description),
           updated_at = NOW()
       RETURNING *`,
      [validated.key, JSON.stringify(validated.value), validated.description || null]
    );
    res.json({ success: true, message: "Pengaturan berhasil diperbarui.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}
