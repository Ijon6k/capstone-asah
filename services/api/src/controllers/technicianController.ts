import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import {
  technicianCreateSchema,
  technicianUpdateSchema,
  technicianScheduleItemSchema,
  technicianBreakSchema,
  technicianLeaveSchema,
} from "../validators/index.ts";
import { z } from "zod";

export async function listTechnicians(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const activeOnly = req.query.active !== "false";
    const sql = `
      SELECT t.id, t.full_name, t.title, t.skills, t.is_active, t.max_daily_capacity,
             t.created_at, t.updated_at,
             COUNT(DISTINCT s.id) AS schedule_days_count,
             COUNT(DISTINCT b.id) FILTER (WHERE b.booking_date >= CURRENT_DATE AND b.status IN ('PENDING', 'CONFIRMED')) AS upcoming_bookings_count
      FROM technicians t
      LEFT JOIN technician_schedules s ON s.technician_id = t.id AND s.is_active = TRUE
      LEFT JOIN bookings b ON b.technician_id = t.id
      WHERE ($1::boolean IS FALSE OR t.is_active = TRUE)
      GROUP BY t.id
      ORDER BY t.full_name ASC
    `;
    const rows = await query(sql, [activeOnly]);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

export async function listAdminTechnicians(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const activeOnly = req.query.active === "true";
    const sql = `
      SELECT t.id, t.full_name, t.email, t.phone, t.title, t.skills, t.is_active, t.max_daily_capacity,
             t.created_at, t.updated_at,
             COUNT(DISTINCT s.id) AS schedule_days_count,
             COUNT(DISTINCT b.id) FILTER (WHERE b.booking_date >= CURRENT_DATE AND b.status IN ('PENDING', 'CONFIRMED')) AS upcoming_bookings_count
      FROM technicians t
      LEFT JOIN technician_schedules s ON s.technician_id = t.id AND s.is_active = TRUE
      LEFT JOIN bookings b ON b.technician_id = t.id
      WHERE ($1::boolean IS FALSE OR t.is_active = TRUE)
      GROUP BY t.id
      ORDER BY t.is_active DESC, t.full_name ASC
    `;
    const rows = await query(sql, [activeOnly]);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

export async function getTechnician(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const techRows = await query(`SELECT * FROM technicians WHERE id = $1`, [id]);
    if (techRows.length === 0) {
      res.status(404).json({ success: false, message: "Teknisi tidak ditemukan." });
      return;
    }
    const schedules = await query(
      `SELECT * FROM technician_schedules WHERE technician_id = $1 ORDER BY day_of_week ASC`,
      [id]
    );
    const breaks = await query(
      `SELECT * FROM technician_breaks WHERE technician_id = $1 ORDER BY day_of_week, start_time ASC`,
      [id]
    );
    const leaves = await query(
      `SELECT * FROM technician_leaves WHERE technician_id = $1 AND end_date >= CURRENT_DATE ORDER BY start_date ASC`,
      [id]
    );

    res.json({
      success: true,
      data: {
        ...techRows[0],
        schedules,
        breaks,
        leaves,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createTechnician(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = technicianCreateSchema.parse(req.body);
    const rows = await query(
      `INSERT INTO technicians (full_name, email, phone, title, skills, max_daily_capacity, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        validated.fullName,
        validated.email,
        validated.phone,
        validated.title,
        validated.skills,
        validated.maxDailyCapacity,
        validated.isActive,
      ]
    );
    res.status(201).json({ success: true, message: "Teknisi berhasil didaftarkan.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function updateTechnician(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const validated = technicianUpdateSchema.parse(req.body);
    const existing = await query(`SELECT id FROM technicians WHERE id = $1`, [id]);
    if (existing.length === 0) {
      res.status(404).json({ success: false, message: "Teknisi tidak ditemukan." });
      return;
    }

    const updates: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (validated.fullName !== undefined) {
      updates.push(`full_name = $${idx++}`);
      values.push(validated.fullName);
    }
    if (validated.email !== undefined) {
      updates.push(`email = $${idx++}`);
      values.push(validated.email);
    }
    if (validated.phone !== undefined) {
      updates.push(`phone = $${idx++}`);
      values.push(validated.phone);
    }
    if (validated.title !== undefined) {
      updates.push(`title = $${idx++}`);
      values.push(validated.title);
    }
    if (validated.skills !== undefined) {
      updates.push(`skills = $${idx++}`);
      values.push(validated.skills);
    }
    if (validated.maxDailyCapacity !== undefined) {
      updates.push(`max_daily_capacity = $${idx++}`);
      values.push(validated.maxDailyCapacity);
    }
    if (validated.isActive !== undefined) {
      updates.push(`is_active = $${idx++}`);
      values.push(validated.isActive);
    }

    if (updates.length === 0) {
      res.json({ success: true, message: "Tidak ada data yang diperbarui." });
      return;
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);
    const sql = `UPDATE technicians SET ${updates.join(", ")} WHERE id = $${idx} RETURNING *`;
    const rows = await query(sql, values);
    res.json({ success: true, message: "Data teknisi berhasil diperbarui.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function deleteTechnician(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    // Cek apakah ada booking aktif mendatang
    const activeBookings = await query(
      `SELECT id FROM bookings WHERE technician_id = $1 AND booking_date >= CURRENT_DATE AND status IN ('PENDING', 'CONFIRMED')`,
      [id]
    );
    if (activeBookings.length > 0) {
      res.status(400).json({
        success: false,
        message: "Teknisi tidak dapat dihapus karena masih memiliki jadwal reservasi aktif mendatang. Silakan nonaktifkan teknisi atau alihkan jadwal terlebih dahulu.",
      });
      return;
    }
    // Soft delete
    await query(`UPDATE technicians SET is_active = FALSE, updated_at = NOW() WHERE id = $1`, [id]);
    res.json({ success: true, message: "Teknisi berhasil dinonaktifkan." });
  } catch (error) {
    next(error);
  }
}

export async function updateTechnicianSchedules(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const bodySchema = z.object({
      schedules: z.array(technicianScheduleItemSchema),
    });
    const { schedules } = bodySchema.parse(req.body);

    // Hapus jadwal lama lalu insert jadwal baru
    await query(`DELETE FROM technician_schedules WHERE technician_id = $1`, [id]);
    for (const item of schedules) {
      await query(
        `INSERT INTO technician_schedules (technician_id, day_of_week, start_time, end_time, is_active)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, item.dayOfWeek, item.startTime, item.endTime, item.isActive]
      );
    }
    res.json({ success: true, message: "Jadwal kerja mingguan teknisi berhasil diperbarui." });
  } catch (error) {
    next(error);
  }
}

export async function addTechnicianBreak(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const validated = technicianBreakSchema.parse(req.body);
    const rows = await query(
      `INSERT INTO technician_breaks (technician_id, day_of_week, start_time, end_time, label)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, validated.dayOfWeek, validated.startTime, validated.endTime, validated.label]
    );
    res.status(201).json({ success: true, message: "Jam istirahat berhasil ditambahkan.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function deleteTechnicianBreak(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { breakId } = req.params;
    await query(`DELETE FROM technician_breaks WHERE id = $1`, [breakId]);
    res.json({ success: true, message: "Jam istirahat berhasil dihapus." });
  } catch (error) {
    next(error);
  }
}

export async function addTechnicianLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const validated = technicianLeaveSchema.parse(req.body);
    const rows = await query(
      `INSERT INTO technician_leaves (technician_id, start_date, end_date, reason)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [id, validated.startDate, validated.endDate, validated.reason]
    );
    res.status(201).json({ success: true, message: "Pengajuan libur/cuti teknisi berhasil dicatat.", data: rows[0] });
  } catch (error) {
    next(error);
  }
}

export async function deleteTechnicianLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { leaveId } = req.params;
    await query(`DELETE FROM technician_leaves WHERE id = $1`, [leaveId]);
    res.json({ success: true, message: "Data libur/cuti teknisi berhasil dihapus." });
  } catch (error) {
    next(error);
  }
}
