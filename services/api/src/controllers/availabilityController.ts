import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { availabilityQuerySchema, calendarRangeQuerySchema } from "../validators/index.ts";

// Helper: Konversi "HH:mm" ke menit sejak 00:00
function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

// Helper: Konversi menit ke "HH:mm"
function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

// Helper: Waktu saat ini di Asia/Jakarta
function getJakartaNow(): { dateStr: string; minutesNow: number } {
  const now = new Date();
  const jakartaStr = now.toLocaleString("en-US", { timeZone: "Asia/Jakarta" });
  const jakartaDate = new Date(jakartaStr);

  const year = jakartaDate.getFullYear();
  const month = (jakartaDate.getMonth() + 1).toString().padStart(2, "0");
  const day = jakartaDate.getDate().toString().padStart(2, "0");
  const dateStr = `${year}-${month}-${day}`;

  const minutesNow = jakartaDate.getHours() * 60 + jakartaDate.getMinutes();
  return { dateStr, minutesNow };
}

export async function listServiceCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rows = await query(
      `SELECT id, code, name, description, duration_minutes, estimated_price_idr, is_active
       FROM service_categories
       WHERE is_active = TRUE
       ORDER BY duration_minutes ASC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

export async function getAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = availabilityQuerySchema.parse(req.query);
    const { date, categoryId, technicianId } = validated;

    // 1. Dapatkan durasi kategori servis
    let serviceDuration = 60;
    let categoryName = "Pemeriksaan Servis";
    if (categoryId) {
      const catRows = await query(
        `SELECT name, duration_minutes FROM service_categories WHERE id = $1 AND is_active = TRUE`,
        [categoryId]
      );
      if (catRows.length > 0) {
        serviceDuration = catRows[0].duration_minutes;
        categoryName = catRows[0].name;
      }
    }

    // 2. Dapatkan pengaturan interval slot
    const intervalSetting = await query(`SELECT value FROM business_settings WHERE key = 'slot_interval_minutes'`);
    const slotInterval = intervalSetting.length > 0 ? Number(intervalSetting[0].value) : 30;

    // 3. Cari day_of_week dari tanggal yang diminta
    const targetDate = new Date(`${date}T00:00:00Z`);
    const dayOfWeek = targetDate.getUTCDay(); // 0=Minggu, 1=Senin, dst.

    const { dateStr: todayJakarta, minutesNow: currentJakartaMinutes } = getJakartaNow();
    const isToday = date === todayJakarta;
    const isPast = date < todayJakarta;

    if (isPast) {
      res.json({
        success: true,
        data: {
          date,
          dayOfWeek,
          serviceDuration,
          categoryName,
          isPast: true,
          isClosed: false,
          totalActiveTechnicians: 0,
          slots: [],
          message: "Tanggal yang dipilih telah berlalu.",
        },
      });
      return;
    }

    // 4. Ambil teknisi yang aktif bekerja pada tanggal ini
    const techSql = `
      SELECT t.id, t.full_name, t.title, s.start_time, s.end_time
      FROM technicians t
      JOIN technician_schedules s ON s.technician_id = t.id AND s.day_of_week = $1 AND s.is_active = TRUE
      WHERE t.is_active = TRUE
        AND ($2::uuid IS NULL OR t.id = $2::uuid)
        AND NOT EXISTS (
          SELECT 1 FROM technician_leaves l
          WHERE l.technician_id = t.id
            AND l.start_date <= $3::date
            AND l.end_date >= $3::date
        )
      ORDER BY t.full_name ASC
    `;
    const activeTechs = await query(techSql, [dayOfWeek, technicianId || null, date]);

    if (activeTechs.length === 0) {
      res.json({
        success: true,
        data: {
          date,
          dayOfWeek,
          serviceDuration,
          categoryName,
          isPast: false,
          isClosed: true,
          totalActiveTechnicians: 0,
          slots: [],
          message: "Tidak ada teknisi yang bertugas pada tanggal ini atau outlet tutup.",
        },
      });
      return;
    }

    // 5. Ambil data break dan existing bookings untuk teknisi aktif
    const techIds = activeTechs.map((t: any) => t.id);

    const breaks = await query(
      `SELECT technician_id, start_time, end_time, label
       FROM technician_breaks
       WHERE technician_id = ANY($1::uuid[]) AND day_of_week = $2`,
      [techIds, dayOfWeek]
    );

    const bookings = await query(
      `SELECT technician_id, start_time, end_time
       FROM bookings
       WHERE technician_id = ANY($1::uuid[])
         AND booking_date = $2::date
         AND status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')`,
      [techIds, date]
    );

    // 6. Tentukan rentang jam kerja terluas
    let minStart = 24 * 60;
    let maxEnd = 0;
    for (const tech of activeTechs) {
      const startMin = timeToMinutes(tech.start_time);
      const endMin = timeToMinutes(tech.end_time);
      if (startMin < minStart) minStart = startMin;
      if (endMin > maxEnd) maxEnd = endMin;
    }

    // 7. Hitung ketersediaan slot waktu
    const slotsMap = new Map<string, {
      time: string;
      endTime: string;
      availableTechnicians: Array<{ id: string; name: string }>;
      capacity: number;
    }>();

    for (let currentSlot = minStart; currentSlot + serviceDuration <= maxEnd; currentSlot += slotInterval) {
      // Jika hari ini, abaikan slot yang sudah lewat (buffer 30 menit ke depan)
      if (isToday && currentSlot <= currentJakartaMinutes + 30) {
        continue;
      }

      const slotStart = currentSlot;
      const slotEnd = currentSlot + serviceDuration;
      const slotTimeStr = minutesToTime(slotStart);
      const slotEndTimeStr = minutesToTime(slotEnd);

      const availableForThisSlot: Array<{ id: string; name: string }> = [];

      for (const tech of activeTechs) {
        const techStart = timeToMinutes(tech.start_time);
        const techEnd = timeToMinutes(tech.end_time);

        // Apakah dalam jam kerja teknisi?
        if (slotStart < techStart || slotEnd > techEnd) {
          continue;
        }

        // Apakah bertabrakan dengan istirahat?
        const techBreaks = breaks.filter((b: any) => b.technician_id === tech.id);
        const hasBreakConflict = techBreaks.some((b: any) => {
          const bStart = timeToMinutes(b.start_time);
          const bEnd = timeToMinutes(b.end_time);
          return slotStart < bEnd && slotEnd > bStart;
        });
        if (hasBreakConflict) continue;

        // Apakah bertabrakan dengan booking lain?
        const techBookings = bookings.filter((b: any) => b.technician_id === tech.id);
        const hasBookingConflict = techBookings.some((b: any) => {
          const bStart = timeToMinutes(b.start_time);
          const bEnd = timeToMinutes(b.end_time);
          return slotStart < bEnd && slotEnd > bStart;
        });
        if (hasBookingConflict) continue;

        availableForThisSlot.push({
          id: tech.id,
          name: tech.full_name,
        });
      }

      if (availableForThisSlot.length > 0) {
        slotsMap.set(slotTimeStr, {
          time: slotTimeStr,
          endTime: slotEndTimeStr,
          availableTechnicians: availableForThisSlot,
          capacity: availableForThisSlot.length,
        });
      }
    }

    const availableSlots = Array.from(slotsMap.values());

    res.json({
      success: true,
      data: {
        date,
        dayOfWeek,
        serviceDuration,
        categoryName,
        isPast: false,
        isClosed: false,
        totalActiveTechnicians: activeTechs.length,
        slots: availableSlots,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCalendarOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = calendarRangeQuerySchema.parse(req.query);
    const { dateStr: todayJakarta } = getJakartaNow();

    let startDateStr = validated.startDate;
    let endDateStr = validated.endDate;

    if (!startDateStr || !endDateStr) {
      const year = validated.year || new Date().getFullYear();
      const month = validated.month || new Date().getMonth() + 1;
      const firstDay = new Date(year, month - 1, 1);
      const lastDay = new Date(year, month, 0);

      const mStr = month.toString().padStart(2, "0");
      startDateStr = `${year}-${mStr}-01`;
      endDateStr = `${year}-${mStr}-${lastDay.getDate().toString().padStart(2, "0")}`;
    }

    // Ambil semua teknisi aktif beserta jadwal dan cuti
    const schedules = await query(`
      SELECT s.technician_id, s.day_of_week
      FROM technician_schedules s
      JOIN technicians t ON t.id = s.technician_id
      WHERE s.is_active = TRUE AND t.is_active = TRUE
    `);

    const leaves = await query(`
      SELECT technician_id, start_date, end_date
      FROM technician_leaves
      WHERE end_date >= $1::date AND start_date <= $2::date
    `, [startDateStr, endDateStr]);

    const bookings = await query(`
      SELECT booking_date, COUNT(*) as count
      FROM bookings
      WHERE booking_date >= $1::date AND booking_date <= $2::date
        AND status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')
      GROUP BY booking_date
    `, [startDateStr, endDateStr]);

    const bookingCountMap = new Map<string, number>();
    for (const b of bookings) {
      const dateKey = b.booking_date instanceof Date ? b.booking_date.toISOString().split("T")[0] : String(b.booking_date);
      bookingCountMap.set(dateKey, Number(b.count));
    }

    // Iterasi setiap hari dalam rentang tanggal
    const results: Array<{
      date: string;
      status: "available" | "limited" | "fully_booked" | "closed" | "past";
      activeTechnicians: number;
      bookedCount: number;
      dayOfWeek: number;
    }> = [];

    const start = new Date(startDateStr);
    const end = new Date(endDateStr);

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const curYear = d.getFullYear();
      const curMonth = (d.getMonth() + 1).toString().padStart(2, "0");
      const curDay = d.getDate().toString().padStart(2, "0");
      const dateKey = `${curYear}-${curMonth}-${curDay}`;
      const dayOfWeek = d.getDay();

      if (dateKey < todayJakarta) {
        results.push({
          date: dateKey,
          status: "past",
          activeTechnicians: 0,
          bookedCount: bookingCountMap.get(dateKey) || 0,
          dayOfWeek,
        });
        continue;
      }

      // Hitung teknisi yang bertugas pada hari tersebut dan tidak cuti
      const scheduledTechIds = new Set(
        schedules
          .filter((s: any) => s.day_of_week === dayOfWeek)
          .map((s: any) => s.technician_id)
      );

      // Kurangi yang cuti
      for (const leave of leaves) {
        const lStart = leave.start_date instanceof Date ? leave.start_date.toISOString().split("T")[0] : String(leave.start_date);
        const lEnd = leave.end_date instanceof Date ? leave.end_date.toISOString().split("T")[0] : String(leave.end_date);
        if (dateKey >= lStart && dateKey <= lEnd) {
          scheduledTechIds.delete(leave.technician_id);
        }
      }

      const activeCount = scheduledTechIds.size;
      const booked = bookingCountMap.get(dateKey) || 0;

      if (activeCount === 0) {
        results.push({
          date: dateKey,
          status: "closed",
          activeTechnicians: 0,
          bookedCount: booked,
          dayOfWeek,
        });
      } else {
        // Asumsi kapasitas rata-rata 6 slot per teknisi per hari
        const approxCapacity = activeCount * 6;
        let status: "available" | "limited" | "fully_booked" = "available";
        if (booked >= approxCapacity) {
          status = "fully_booked";
        } else if (booked >= approxCapacity * 0.7) {
          status = "limited";
        }

        results.push({
          date: dateKey,
          status,
          activeTechnicians: activeCount,
          bookedCount: booked,
          dayOfWeek,
        });
      }
    }

    res.json({
      success: true,
      data: {
        startDate: startDateStr,
        endDate: endDateStr,
        days: results,
      },
    });
  } catch (error) {
    next(error);
  }
}
