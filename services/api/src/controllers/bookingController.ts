import type { Request, Response, NextFunction } from "express";
import { db, query } from "../config/database.ts";
import {
  bookingCreateSchema,
  bookingVerifySchema,
  bookingCancelSchema,
  bookingStatusUpdateSchema,
} from "../validators/index.ts";

function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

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

function generateBookingNumber(dateStr: string): string {
  const cleanDate = dateStr.replace(/-/g, "");
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `BKG-${cleanDate}-${randomSuffix}`;
}

export async function createBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  const client = await db.connect();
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

    // 1. Ambil data kategori layanan & durasi
    const catRes = await client.query(
      `SELECT id, name, duration_minutes, estimated_price_idr FROM service_categories WHERE id = $1 AND is_active = TRUE`,
      [categoryId]
    );
    if (catRes.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Kategori layanan tidak valid atau tidak aktif." });
      return;
    }
    const category = catRes.rows[0];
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
           )`,
        [dayOfWeek, bookingDate]
      );
      candidateTechIds = activeTechsRes.rows.map((r: any) => r.id);
    }

    if (candidateTechIds.length === 0) {
      await client.query("ROLLBACK");
      res.status(400).json({
        success: false,
        message: "Tidak ada teknisi aktif yang bertugas pada tanggal dan waktu tersebut.",
      });
      return;
    }

    // 4. Cari teknisi yang benar-benar bebas dari konflik slot
    let assignedTechId: string | null = null;

    for (const techId of candidateTechIds) {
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

      // Cek konflik booking lain (dengan row-level lock)
      const conflictRes = await client.query(
        `SELECT id FROM bookings
         WHERE technician_id = $1
           AND booking_date = $2::date
           AND status IN ('PENDING', 'CONFIRMED', 'IN_PROGRESS')
           AND start_time < $4::time AND end_time > $3::time
         FOR UPDATE`,
        [techId, bookingDate, startTime, endTime]
      );
      if (conflictRes.rows.length > 0) continue;

      // Teknisi ini memenuhi syarat dan bebas bentrok
      assignedTechId = techId;
      break;
    }

    if (!assignedTechId) {
      await client.query("ROLLBACK");
      res.status(409).json({
        success: false,
        message: "Slot waktu yang dipilih telah terisi penuh atau teknisi sedang istirahat. Silakan pilih slot waktu lain.",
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
        categoryId,
        bookingDate,
        startTime,
        endTime,
        deviceInfo || null,
        reportedIssue || null,
        customerNotes || null,
      ]
    );

    // Ambil nama teknisi yang ditugaskan
    const techNameRes = await client.query(`SELECT full_name FROM technicians WHERE id = $1`, [assignedTechId]);
    const techName = techNameRes.rows[0]?.full_name || "Teknisi Bertugas";

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Reservasi servis berhasil dikonfirmasi!",
      data: {
        bookingNumber,
        bookingDate,
        startTime,
        endTime,
        serviceCategory: category.name,
        technicianName: techName,
        customerName,
        customerPhone,
        status: "CONFIRMED",
        createdAt: insertRes.rows[0].created_at,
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
              sc.name AS service_name, sc.duration_minutes, sc.estimated_price_idr
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN technicians t ON t.id = b.technician_id
       JOIN service_categories sc ON sc.id = b.category_id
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

    await query(
      `UPDATE bookings
       SET status = 'CANCELLED', cancellation_reason = $1, updated_at = NOW()
       WHERE id = $2`,
      [validated.reason || "Dibatalkan oleh pelanggan via web", booking.id]
    );

    res.json({ success: true, message: "Reservasi booking berhasil dibatalkan." });
  } catch (error) {
    next(error);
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
             sc.name AS service_name
      FROM bookings b
      JOIN customers c ON c.id = b.customer_id
      JOIN technicians t ON t.id = b.technician_id
      JOIN service_categories sc ON sc.id = b.category_id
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
      sql += ` AND (b.booking_number ILIKE $${idx} OR c.name ILIKE $${idx} OR c.phone ILIKE $${idx})`;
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
  try {
    const { id } = req.params;
    const validated = bookingStatusUpdateSchema.parse(req.body);

    const existing = await query(`SELECT id FROM bookings WHERE id = $1`, [id]);
    if (existing.length === 0) {
      res.status(404).json({ success: false, message: "Booking tidak ditemukan." });
      return;
    }

    await query(
      `UPDATE bookings
       SET status = $1,
           technician_id = COALESCE($2::uuid, technician_id),
           customer_notes = COALESCE($3, customer_notes),
           updated_at = NOW()
       WHERE id = $4`,
      [validated.status, validated.technicianId || null, validated.notes || null, id]
    );

    res.json({ success: true, message: `Status reservasi berhasil diubah menjadi ${validated.status}.` });
  } catch (error) {
    next(error);
  }
}
