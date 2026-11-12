import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { availabilityQuerySchema, calendarRangeQuerySchema } from "../validators/index.ts";
import { timeToMinutes, minutesToTime, getJakartaNow } from "../utils/ticketBookingSync.ts";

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

function ticketBelongsToTech(ticket: any, tech: any): boolean {
  if (ticket.technician_id) {
    return ticket.technician_id === tech.id;
  }
  if (ticket.technician_name && tech.full_name) {
    return (
      String(ticket.technician_name).trim().toLowerCase() ===
      String(tech.full_name).trim().toLowerCase()
    );
  }
  return false;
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
          operatingHours: { isOpen: false, openTime: null, closeTime: null },
          activeTechnicians: [],
          scheduledBlocks: [],
          slots: [],
          message: "Tanggal yang dipilih telah berlalu.",
        },
      });
      return;
    }

    // 4. Ambil teknisi yang aktif bekerja pada tanggal ini
    const techSql = `
      SELECT t.id, t.full_name, t.title, t.max_daily_capacity, s.start_time, s.end_time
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
          operatingHours: { isOpen: false, openTime: null, closeTime: null },
          activeTechnicians: [],
          scheduledBlocks: [],
          slots: [],
          message: dayOfWeek === 0
            ? "Outlet tutup pada hari Minggu. Buka kembali Senin–Sabtu pukul 10:00 – 22:00 WIB."
            : "Tidak ada teknisi yang bertugas pada tanggal ini atau outlet tutup.",
        },
      });
      return;
    }

    // 5. Ambil data break, existing bookings, dan tiket terjadwal toko internal (unlinked)
    const techIds = activeTechs.map((t: any) => t.id);

    const [breaks, bookings, scheduledTickets] = await Promise.all([
      query(
        `SELECT technician_id, start_time, end_time, label
         FROM technician_breaks
         WHERE technician_id = ANY($1::uuid[]) AND day_of_week = $2`,
        [techIds, dayOfWeek]
      ),
      query(
        `SELECT b.technician_id, t.full_name AS technician_name, b.start_time, b.end_time
         FROM bookings b
         LEFT JOIN technicians t ON t.id = b.technician_id
         WHERE b.booking_date = $1::date
           AND b.status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')
           AND ($2::uuid IS NULL OR b.technician_id = $2::uuid)`,
        [date, technicianId || null]
      ),
      query(
        `SELECT technician_id, technician_name,
                TO_CHAR(scheduled_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS start_time,
                COALESCE(duration_minutes, 60) AS duration_minutes
         FROM service_tickets
         WHERE scheduled_at IS NOT NULL
           AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date
           AND booking_id IS NULL
           AND status NOT IN ('Completed', 'Billed', 'Cancelled')`,
        [date]
      ),
    ]);

    // 6. Tentukan rentang jam kerja terluas & indeks kesibukan tiap teknisi
    let minStart = 24 * 60;
    let maxEnd = 0;
    const busyByTech = new Map<string, Array<{ startMin: number; endMin: number }>>();
    const jobCountByTech = new Map<string, number>();

    for (const tech of activeTechs) {
      const startMin = timeToMinutes(tech.start_time);
      const endMin = timeToMinutes(tech.end_time);
      if (startMin < minStart) minStart = startMin;
      if (endMin > maxEnd) maxEnd = endMin;

      const techBookings = bookings
        .filter((b: any) => b.technician_id === tech.id)
        .map((b: any) => ({
          startMin: timeToMinutes(b.start_time),
          endMin: timeToMinutes(b.end_time),
        }));

      const techTickets = scheduledTickets
        .filter((st: any) => ticketBelongsToTech(st, tech))
        .map((st: any) => {
          const stStart = timeToMinutes(st.start_time);
          return {
            startMin: stStart,
            endMin: stStart + Number(st.duration_minutes || 60),
          };
        });

      const combined = [...techBookings, ...techTickets];
      busyByTech.set(tech.id, combined);
      jobCountByTech.set(tech.id, combined.length);
    }

    // 7. Hitung ketersediaan slot waktu
    const slotsMap = new Map<
      string,
      {
        time: string;
        endTime: string;
        availableTechnicians: Array<{ id: string; name: string }>;
        capacity: number;
      }
    >();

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

        // Cek apakah kuota harian teknisi sudah penuh
        const dailyJobs = jobCountByTech.get(tech.id) || 0;
        const maxDaily = Number(tech.max_daily_capacity || 6);
        if (dailyJobs >= maxDaily) {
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

        // Apakah bertabrakan dengan booking lain atau tiket terjadwal di toko?
        const techBusy = busyByTech.get(tech.id) || [];
        const hasConflict = techBusy.some(
          (item) => slotStart < item.endMin && slotEnd > item.startMin
        );
        if (hasConflict) continue;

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

    const activeTechsSummary = activeTechs.map((t: any) => ({
      id: t.id,
      name: t.full_name,
      title: t.title,
      startTime: String(t.start_time).slice(0, 5),
      endTime: String(t.end_time).slice(0, 5),
    }));

    const selectedTechObj = technicianId
      ? activeTechs.find((t: any) => t.id === technicianId)
      : null;

    const scheduledBlocks = [
      ...bookings.map((b: any) => ({
        startTime: String(b.start_time).slice(0, 5),
        endTime: String(b.end_time).slice(0, 5),
        technicianName: b.technician_name || "Teknisi Outlet",
        source: "booking" as const,
      })),
      ...scheduledTickets
        .filter((st: any) => !selectedTechObj || ticketBelongsToTech(st, selectedTechObj))
        .map((st: any) => {
          const stStart = timeToMinutes(st.start_time);
          const stEnd = stStart + Number(st.duration_minutes || 60);
          return {
            startTime: String(st.start_time).slice(0, 5),
            endTime: minutesToTime(stEnd),
            technicianName: st.technician_name || "Teknisi Outlet",
            source: "ticket" as const,
          };
        }),
    ].sort((a, b) => a.startTime.localeCompare(b.startTime));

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
        operatingHours: {
          isOpen: true,
          openTime: minutesToTime(minStart),
          closeTime: minutesToTime(maxEnd),
        },
        activeTechnicians: activeTechsSummary,
        scheduledBlocks,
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
      const [yNow, mNow] = todayJakarta.split("-").map(Number);
      const year = validated.year || yNow;
      const month = validated.month || mNow;
      const lastDay = new Date(Date.UTC(year, month, 0));

      const mStr = month.toString().padStart(2, "0");
      startDateStr = `${year}-${mStr}-01`;
      endDateStr = `${year}-${mStr}-${lastDay.getUTCDate().toString().padStart(2, "0")}`;
    }

    // Ambil semua teknisi aktif beserta jadwal, kapasitas harian, dan cuti
    const [schedules, leaves, bookings, unlinkedTickets] = await Promise.all([
      query(`
        SELECT s.technician_id, s.day_of_week, t.max_daily_capacity
        FROM technician_schedules s
        JOIN technicians t ON t.id = s.technician_id
        WHERE s.is_active = TRUE AND t.is_active = TRUE
      `),
      query(
        `SELECT technician_id, start_date, end_date
         FROM technician_leaves
         WHERE end_date >= $1::date AND start_date <= $2::date`,
        [startDateStr, endDateStr]
      ),
      query(
        `SELECT booking_date, COUNT(*) as count
         FROM bookings
         WHERE booking_date >= $1::date AND booking_date <= $2::date
           AND status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')
         GROUP BY booking_date`,
        [startDateStr, endDateStr]
      ),
      query(
        `SELECT (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date AS ticket_date, COUNT(*) as count
         FROM service_tickets
         WHERE scheduled_at IS NOT NULL
           AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date >= $1::date
           AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date <= $2::date
           AND booking_id IS NULL
           AND status NOT IN ('Completed', 'Billed', 'Cancelled')
         GROUP BY 1`,
        [startDateStr, endDateStr]
      ),
    ]);

    const bookingCountMap = new Map<string, number>();
    const addToDateMap = (rows: any[], fieldName: string) => {
      for (const r of rows) {
        const raw = r[fieldName];
        const dateKey = raw instanceof Date ? raw.toISOString().split("T")[0] : String(raw).slice(0, 10);
        bookingCountMap.set(dateKey, (bookingCountMap.get(dateKey) || 0) + Number(r.count || 0));
      }
    };
    addToDateMap(bookings, "booking_date");
    addToDateMap(unlinkedTickets, "ticket_date");

    // Iterasi setiap hari dalam rentang tanggal menggunakan UTC murni agar bebas pergeseran timezone
    const results: Array<{
      date: string;
      status: "available" | "limited" | "fully_booked" | "closed" | "past";
      activeTechnicians: number;
      bookedCount: number;
      dayOfWeek: number;
    }> = [];

    const start = new Date(`${startDateStr}T00:00:00Z`);
    const end = new Date(`${endDateStr}T00:00:00Z`);

    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const curYear = d.getUTCFullYear();
      const curMonth = (d.getUTCMonth() + 1).toString().padStart(2, "0");
      const curDay = d.getUTCDate().toString().padStart(2, "0");
      const dateKey = `${curYear}-${curMonth}-${curDay}`;
      const dayOfWeek = d.getUTCDay();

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
      const techCapMap = new Map<string, number>();
      for (const s of schedules) {
        if (s.day_of_week === dayOfWeek) {
          techCapMap.set(s.technician_id, Number(s.max_daily_capacity || 6));
        }
      }

      for (const leave of leaves) {
        const lStart = leave.start_date instanceof Date ? leave.start_date.toISOString().split("T")[0] : String(leave.start_date).slice(0, 10);
        const lEnd = leave.end_date instanceof Date ? leave.end_date.toISOString().split("T")[0] : String(leave.end_date).slice(0, 10);
        if (dateKey >= lStart && dateKey <= lEnd) {
          techCapMap.delete(leave.technician_id);
        }
      }

      const activeCount = techCapMap.size;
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
        const approxCapacity = Array.from(techCapMap.values()).reduce((sum, cap) => sum + cap, 0);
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
