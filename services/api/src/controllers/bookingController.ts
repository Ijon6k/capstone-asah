import type { Request, Response, NextFunction } from "express";
import { db, query } from "../config/database.ts";
import {
  bookingCreateSchema,
  bookingVerifySchema,
  bookingCancelSchema,
  bookingStatusUpdateSchema,
} from "../validators/index.ts";
import {
  timeToMinutes,
  minutesToTime,
  getJakartaNow,
  mapBookingStatusToTicketStatus,
  generateUniqueTicketNumber,
} from "../utils/ticketBookingSync.ts";

function generateBookingNumber(dateStr: string): string {
  const cleanDate = dateStr.replace(/-/g, "");
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `BKG-${cleanDate}-${randomSuffix}`;
}

export async function createBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  const client = await db.connect();
  const execClientQuery = async (text: string, params?: any[]) => {
    const r = await client.query(text, params);
    return r.rows;
  };

  try {
    const validated = bookingCreateSchema.parse(req.body);
    const {
      customerName,
      customerPhone,
      customerEmail,
      categoryId,
      bookingDate,
      startTime,
      deviceInfo,
      reportedIssue,
      customerNotes,
    } = validated;

    const { dateStr: todayJakarta, minutesNow: currentJakartaMinutes } = getJakartaNow();
    const startMin = timeToMinutes(startTime);

    if (bookingDate < todayJakarta) {
      res.status(400).json({ success: false, message: "Tidak dapat melakukan reservasi untuk tanggal yang telah lewat." });
      return;
    }
    if (bookingDate === todayJakarta && startMin <= currentJakartaMinutes + 30) {
      res.status(400).json({ success: false, message: "Waktu reservasi terlalu dekat atau telah lewat. Pilih slot minimal 30 menit ke depan." });
      return;
    }

    // Mulai Transaksi Database ACID
    await client.query("BEGIN");

    // 1. Ambil data kategori layanan & durasi (fallback ke kategori diagnosa/konsultasi default jika tidak dikirim)
    const catRes = categoryId
      ? await client.query(
          `SELECT id, name, duration_minutes, estimated_price_idr
           FROM service_categories
           WHERE id = $1 AND is_active = TRUE`,
          [categoryId]
        )
      : await client.query(
          `SELECT id, name, duration_minutes, estimated_price_idr
           FROM service_categories
           WHERE is_active = TRUE
           ORDER BY CASE WHEN code = 'DIAGNOSTIC' THEN 0 ELSE 1 END, duration_minutes ASC
           LIMIT 1`
        );
    if (catRes.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Kategori layanan tidak valid atau tidak aktif." });
      return;
    }
    const category = catRes.rows[0];
    const effectiveCategoryId = category.id;
    const duration = category.duration_minutes;
    const endMin = startMin + duration;
    const endTime = minutesToTime(endMin);

    // 2. Dapatkan day of week
    const targetDate = new Date(`${bookingDate}T00:00:00Z`);
    const dayOfWeek = targetDate.getUTCDay();

    // 3. Tentukan calon teknisi (spesifik atau otomatis pilih teknisi yang senggang)
    let candidateTechIds: string[] = [];
    if (validated.technicianId) {
      candidateTechIds = [validated.technicianId];
    } else {
      const activeTechsRes = await client.query(
        `SELECT t.id
         FROM technicians t
         JOIN technician_schedules s ON s.technician_id = t.id AND s.day_of_week = $1 AND s.is_active = TRUE
         WHERE t.is_active = TRUE
           AND NOT EXISTS (
             SELECT 1 FROM technician_leaves l
             WHERE l.technician_id = t.id
               AND l.start_date <= $2::date
               AND l.end_date >= $2::date
           )
         ORDER BY t.full_name ASC`,
        [dayOfWeek, bookingDate]
      );
      candidateTechIds = activeTechsRes.rows.map((r: any) => r.id);
    }

    if (candidateTechIds.length === 0) {
      await client.query("ROLLBACK");
      res.status(400).json({
        success: false,
        message: "Outlet tutup atau tidak ada teknisi yang bertugas pada tanggal tersebut (buka Senin–Sabtu, 10:00–22:00 WIB).",
      });
      return;
    }

    // Pastikan jam kedatangan berada di rentang jam operasional hari itu
    const windowRes = await client.query(
      `SELECT MIN(s.start_time) AS open_time, MAX(s.end_time) AS close_time
       FROM technician_schedules s
       WHERE s.technician_id = ANY($1::uuid[]) AND s.day_of_week = $2 AND s.is_active = TRUE`,
      [candidateTechIds, dayOfWeek]
    );
    if (windowRes.rows[0]?.open_time && windowRes.rows[0]?.close_time) {
      const openMin = timeToMinutes(windowRes.rows[0].open_time);
      const closeMin = timeToMinutes(windowRes.rows[0].close_time);
      if (startMin < openMin || endMin > closeMin) {
        const latestStart = minutesToTime(closeMin - duration);
        await client.query("ROLLBACK");
        res.status(400).json({
          success: false,
          message: `Jam kedatangan di luar jam operasional (${String(windowRes.rows[0].open_time).slice(0, 5)} – ${String(windowRes.rows[0].close_time).slice(0, 5)} WIB). Pilih jam antara ${String(windowRes.rows[0].open_time).slice(0, 5)} – ${latestStart} WIB.`,
        });
        return;
      }
    }

    // 4. Cari teknisi yang benar-benar bebas dari konflik slot & kapasitas harian (dengan row lock)
    let assignedTechId: string | null = null;
    let assignedTechName = "Teknisi Bertugas";

    for (const techId of candidateTechIds) {
      const techLockRes = await client.query(
        `SELECT id, full_name, max_daily_capacity, is_active
         FROM technicians
         WHERE id = $1
         FOR UPDATE`,
        [techId]
      );
      if (techLockRes.rows.length === 0 || !techLockRes.rows[0].is_active) continue;
      const techRow = techLockRes.rows[0];

      // Cek apakah teknisi sedang cuti
      const leaveRes = await client.query(
        `SELECT 1 FROM technician_leaves
         WHERE technician_id = $1 AND start_date <= $2::date AND end_date >= $2::date`,
        [techId, bookingDate]
      );
      if (leaveRes.rows.length > 0) continue;

      // Cek jadwal kerja teknisi
      const schedRes = await client.query(
        `SELECT start_time, end_time FROM technician_schedules WHERE technician_id = $1 AND day_of_week = $2 AND is_active = TRUE`,
        [techId, dayOfWeek]
      );
      if (schedRes.rows.length === 0) continue;

      const techStart = timeToMinutes(schedRes.rows[0].start_time);
      const techEnd = timeToMinutes(schedRes.rows[0].end_time);
      if (startMin < techStart || endMin > techEnd) continue;

      // Cek istirahat
      const breakRes = await client.query(
        `SELECT start_time, end_time FROM technician_breaks
         WHERE technician_id = $1 AND day_of_week = $2
           AND start_time < $4::time AND end_time > $3::time`,
        [techId, dayOfWeek, startTime, endTime]
      );
      if (breakRes.rows.length > 0) continue;

      // Cek konflik & kapasitas dari tabel bookings
      const dayBookingsRes = await client.query(
        `SELECT id, start_time, end_time FROM bookings
         WHERE technician_id = $1
           AND booking_date = $2::date
           AND status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')
         FOR UPDATE`,
        [techId, bookingDate]
      );
      const hasBookingConflict = dayBookingsRes.rows.some((b: any) => {
        const bStart = timeToMinutes(b.start_time);
        const bEnd = timeToMinutes(b.end_time);
        return startMin < bEnd && endMin > bStart;
      });
      if (hasBookingConflict) continue;

      // Cek konflik & kapasitas dari tiket terjadwal toko internal (unlinked service_tickets)
      const dayTicketsRes = await client.query(
        `SELECT id,
                TO_CHAR(scheduled_at AT TIME ZONE 'Asia/Jakarta', 'HH24:MI') AS start_time,
                COALESCE(duration_minutes, 60) AS duration_minutes
         FROM service_tickets
         WHERE scheduled_at IS NOT NULL
           AND (scheduled_at AT TIME ZONE 'Asia/Jakarta')::date = $1::date
           AND booking_id IS NULL
           AND status NOT IN ('Completed', 'Billed', 'Cancelled')
           AND (
             technician_id = $2
             OR (technician_id IS NULL AND LOWER(TRIM(COALESCE(technician_name, ''))) = LOWER(TRIM($3)))
           )
         FOR UPDATE`,
        [bookingDate, techId, techRow.full_name]
      );

      const hasTicketConflict = dayTicketsRes.rows.some((st: any) => {
        const stStart = timeToMinutes(st.start_time);
        const stEnd = stStart + Number(st.duration_minutes || 60);
        return startMin < stEnd && endMin > stStart;
      });
      if (hasTicketConflict) continue;

      const totalDailyJobs = dayBookingsRes.rows.length + dayTicketsRes.rows.length;
      if (totalDailyJobs >= Number(techRow.max_daily_capacity || 6)) {
        continue;
      }

      assignedTechId = techId;
      assignedTechName = techRow.full_name;
      break;
    }

    if (!assignedTechId) {
      await client.query("ROLLBACK");
      res.status(409).json({
        success: false,
        message: "Slot waktu yang dipilih telah terisi penuh atau teknisi sedang istirahat/bertugas di tiket lain. Silakan pilih slot waktu atau teknisi lain.",
      });
      return;
    }

    // 5. Hubungkan atau daftarkan pelanggan
    const custRes = await client.query(
      `SELECT id FROM customers WHERE phone = $1`,
      [customerPhone]
    );
    let customerId: string;
    if (custRes.rows.length > 0) {
      customerId = custRes.rows[0].id;
    } else {
      const newCust = await client.query(
        `INSERT INTO customers (name, phone, email) VALUES ($1, $2, $3) RETURNING id`,
        [customerName, customerPhone, customerEmail || null]
      );
      customerId = newCust.rows[0].id;
    }

    // 6. Buat Nomor Booking Unik
    let bookingNumber = generateBookingNumber(bookingDate);
    let isUnique = false;
    while (!isUnique) {
      const checkNum = await client.query(`SELECT 1 FROM bookings WHERE booking_number = $1`, [bookingNumber]);
      if (checkNum.rows.length === 0) {
        isUnique = true;
      } else {
        bookingNumber = generateBookingNumber(bookingDate);
      }
    }

    // 7. Simpan Record Booking
    const insertRes = await client.query(
      `INSERT INTO bookings (
         booking_number, customer_id, technician_id, category_id,
         booking_date, start_time, end_time, status,
         device_info, reported_issue, customer_notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'CONFIRMED', $8, $9, $10)
       RETURNING *`,
      [
        bookingNumber,
        customerId,
        assignedTechId,
        effectiveCategoryId,
        bookingDate,
        startTime,
        endTime,
        deviceInfo || null,
        reportedIssue || null,
        customerNotes || null,
      ]
    );

    const createdBooking = insertRes.rows[0];

    // 8. Write-back atomik ke antrean service_tickets + linimasa awal ticket_timeline
    const scheduledIso = `${bookingDate}T${startTime}:00+07:00`;
    const preferredTicketCode = `TKT-${bookingNumber.replace(/\D/g, "").slice(-6)}`;
    const ticketCode = await generateUniqueTicketNumber(execClientQuery, preferredTicketCode);

    const issueAndNotes = [
      reportedIssue ? `Keluhan: ${reportedIssue}` : null,
      customerNotes ? `Catatan: ${customerNotes}` : null,
      `Ref Booking: ${bookingNumber}`,
    ]
      .filter(Boolean)
      .join(" | ");

    const ticketInsert = await client.query(
      `INSERT INTO service_tickets (
         ticket_number, booking_id, guest_name, guest_phone, device_model, activity_name,
         service_type, location, technician_id, technician_name, duration_minutes,
         estimated_total, notes, status, scheduled_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'In-Store', 'Outlet Codeva Tech', $7, $8, $9, $10, $11, 'Scheduled', $12)
       RETURNING id, ticket_number`,
      [
        ticketCode,
        createdBooking.id,
        customerName,
        customerPhone,
        deviceInfo || "Perangkat Pelanggan",
        `[Online Booking] ${category.name}`,
        assignedTechId,
        assignedTechName,
        duration,
        category.estimated_price_idr || 0,
        issueAndNotes,
        scheduledIso,
      ]
    );

    const createdTicket = ticketInsert.rows[0];

    await client.query(
      `INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by)
       VALUES ($1, 'Reservasi Online Dikonfirmasi', $2, 'Scheduled', 'ONLINE_BOOKING')`,
      [
        createdTicket.id,
        `Slot ${bookingDate} pukul ${startTime}–${endTime} WIB dialokasikan ke teknisi ${assignedTechName} (${bookingNumber}).`,
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Reservasi servis berhasil dikonfirmasi!",
      data: {
        bookingNumber,
        ticketNumber: createdTicket.ticket_number,
        bookingDate,
        startTime,
        endTime,
        serviceCategory: category.name,
        technicianName: assignedTechName,
        customerName,
        customerPhone,
        status: "CONFIRMED",
        createdAt: createdBooking.created_at,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
}

export async function verifyBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const validated = bookingVerifySchema.parse(req.body);
    const rows = await query(
      `SELECT b.id, b.booking_number, b.booking_date, b.start_time, b.end_time, b.status,
              b.device_info, b.reported_issue, b.customer_notes, b.cancellation_reason, b.created_at,
              c.name AS customer_name, c.phone AS customer_phone,
              t.full_name AS technician_name,
              sc.name AS service_name, sc.duration_minutes, sc.estimated_price_idr,
              st.ticket_number
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN technicians t ON t.id = b.technician_id
       JOIN service_categories sc ON sc.id = b.category_id
       LEFT JOIN service_tickets st ON st.booking_id = b.id
       WHERE UPPER(b.booking_number) = UPPER($1)`,
      [validated.bookingNumber]
    );

    if (rows.length === 0) {
      res.status(404).json({ success: false, message: "Nomor reservasi booking tidak ditemukan." });
      return;
    }

    const b = rows[0];
    const cleanPhone = b.customer_phone.replace(/\D/g, "");
    if (!cleanPhone.endsWith(validated.phoneLast4)) {
      res.status(403).json({
        success: false,
        message: "4 digit nomor telepon tidak cocok dengan data pemesan reservasi ini.",
      });
      return;
    }

    res.json({
      success: true,
      data: {
        bookingNumber: b.booking_number,
        ticketNumber: b.ticket_number || null,
        bookingDate: b.booking_date,
        startTime: b.start_time,
        endTime: b.end_time,
        status: b.status,
        deviceInfo: b.device_info,
        reportedIssue: b.reported_issue,
        customerName: b.customer_name,
        technicianName: b.technician_name,
        serviceName: b.service_name,
        durationMinutes: b.duration_minutes,
        estimatedPriceIdr: b.estimated_price_idr,
        createdAt: b.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  const client = await db.connect();
  try {
    const { bookingNumber } = req.params;
    const validated = bookingCancelSchema.parse(req.body);

    const rows = await query(
      `SELECT b.id, b.status, b.booking_date, b.start_time, c.phone
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       WHERE UPPER(b.booking_number) = UPPER($1)`,
      [bookingNumber]
    );

    if (rows.length === 0) {
      res.status(404).json({ success: false, message: "Reservasi booking tidak ditemukan." });
      return;
    }

    const booking = rows[0];
    const cleanPhone = booking.phone.replace(/\D/g, "");
    if (!cleanPhone.endsWith(validated.phoneLast4)) {
      res.status(403).json({ success: false, message: "4 digit nomor telepon tidak valid." });
      return;
    }

    if (booking.status === "CANCELLED") {
      res.status(400).json({ success: false, message: "Reservasi ini telah dibatalkan sebelumnya." });
      return;
    }
    if (booking.status === "COMPLETED") {
      res.status(400).json({ success: false, message: "Reservasi servis yang sudah selesai tidak dapat dibatalkan." });
      return;
    }

    const reasonText = validated.reason || "Dibatalkan oleh pelanggan via web";

    await client.query("BEGIN");
    await client.query(
      `UPDATE bookings
       SET status = 'CANCELLED', cancellation_reason = $1, updated_at = NOW()
       WHERE id = $2`,
      [reasonText, booking.id]
    );

    const syncedTickets = await client.query(
      `UPDATE service_tickets
       SET status = 'Cancelled', updated_at = NOW()
       WHERE booking_id = $1
       RETURNING id`,
      [booking.id]
    );

    for (const st of syncedTickets.rows) {
      await client.query(
        `INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by)
         VALUES ($1, 'Reservasi Dibatalkan', $2, 'Cancelled', 'CUSTOMER')`,
        [st.id, reasonText]
      );
    }

    await client.query("COMMIT");

    res.json({ success: true, message: "Reservasi booking berhasil dibatalkan." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    next(error);
  } finally {
    client.release();
  }
}

export async function listBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { date, technicianId, status, search } = req.query;
    let sql = `
      SELECT b.id, b.booking_number, b.booking_date, b.start_time, b.end_time, b.status,
             b.device_info, b.reported_issue, b.created_at,
             c.name AS customer_name, c.phone AS customer_phone,
             t.full_name AS technician_name,
             sc.name AS service_name,
             st.ticket_number
      FROM bookings b
      JOIN customers c ON c.id = b.customer_id
      JOIN technicians t ON t.id = b.technician_id
      JOIN service_categories sc ON sc.id = b.category_id
      LEFT JOIN service_tickets st ON st.booking_id = b.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let idx = 1;

    if (date) {
      sql += ` AND b.booking_date = $${idx++}::date`;
      params.push(date);
    }
    if (technicianId) {
      sql += ` AND b.technician_id = $${idx++}::uuid`;
      params.push(technicianId);
    }
    if (status) {
      sql += ` AND b.status = $${idx++}`;
      params.push(status);
    }
    if (search) {
      sql += ` AND (b.booking_number ILIKE $${idx} OR st.ticket_number ILIKE $${idx} OR c.name ILIKE $${idx} OR c.phone ILIKE $${idx})`;
      params.push(`%${search}%`);
      idx++;
    }

    sql += ` ORDER BY b.booking_date DESC, b.start_time ASC LIMIT 100`;
    const rows = await query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

export async function updateBookingStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  const client = await db.connect();
  try {
    const { id } = req.params;
    const validated = bookingStatusUpdateSchema.parse(req.body);

    const existing = await query(`SELECT id, technician_id FROM bookings WHERE id = $1`, [id]);
    if (existing.length === 0) {
      res.status(404).json({ success: false, message: "Booking tidak ditemukan." });
      return;
    }

    let newTechName: string | null = null;
    if (validated.technicianId) {
      const techRows = await query(`SELECT full_name FROM technicians WHERE id = $1`, [validated.technicianId]);
      newTechName = techRows[0]?.full_name || null;
    }

    await client.query("BEGIN");

    await client.query(
      `UPDATE bookings
       SET status = $1,
           technician_id = COALESCE($2::uuid, technician_id),
           customer_notes = COALESCE($3, customer_notes),
           updated_at = NOW()
       WHERE id = $4`,
      [validated.status, validated.technicianId || null, validated.notes || null, id]
    );

    const mappedTicketStatus = mapBookingStatusToTicketStatus(validated.status);
    const isCompleted = mappedTicketStatus === "Completed";

    const syncedTickets = await client.query(
      `UPDATE service_tickets
       SET status = CASE WHEN status = 'Billed' AND $1 = 'Completed' THEN 'Billed' ELSE $1 END,
           technician_id = COALESCE($2::uuid, technician_id),
           technician_name = COALESCE($3, technician_name),
           completed_at = CASE WHEN $4::boolean THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
           updated_at = NOW()
       WHERE booking_id = $5
       RETURNING id`,
      [mappedTicketStatus, validated.technicianId || null, newTechName, isCompleted, id]
    );

    for (const st of syncedTickets.rows) {
      await client.query(
        `INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by)
         VALUES ($1, $2, $3, $4, 'ADMIN')`,
        [
          st.id,
          `Status Booking Diperbarui: ${validated.status}`,
          validated.notes || `Status reservasi disinkronkan dari konsol CS menjadi ${mappedTicketStatus}.`,
          mappedTicketStatus,
        ]
      );
    }

    await client.query("COMMIT");

    res.json({ success: true, message: `Status reservasi berhasil diubah menjadi ${validated.status}.` });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => null);
    next(error);
  } finally {
    client.release();
  }
}
