import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";

export async function internalLookupService(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { serviceNumber } = req.params;

    // 1. Cek service_tickets & bookings terlebih dahulu (Tiket Toko & Online Booking)
    const ticketRows = await query(
      `SELECT COALESCE(st.ticket_number, 'TKT-' || UPPER(SUBSTRING(st.id::text, 31, 6))) as ticket_code,
              st.device_model, st.activity_name, st.notes, st.status,
              st.scheduled_at, st.technician_name,
              (
                SELECT note FROM ticket_timeline tt
                WHERE tt.ticket_id = st.id
                ORDER BY tt.created_at DESC
                LIMIT 1
              ) AS latest_timeline_note
       FROM service_tickets st
       LEFT JOIN bookings b ON st.booking_id = b.id
       WHERE UPPER(st.ticket_number) = UPPER($1)
          OR UPPER(b.booking_number) = UPPER($1)
          OR (st.ticket_number IS NULL AND 'TKT-' || UPPER(SUBSTRING(st.id::text, 31, 6)) = UPPER($1))
       LIMIT 1`,
      [serviceNumber]
    );

    if (ticketRows.length > 0) {
      const t = ticketRows[0];
      const statusMap: Record<string, string> = {
        Scheduled: "RECEIVED",
        "In Progress": "IN_PROGRESS",
        "Ready for Pickup": "READY_FOR_PICKUP",
        Completed: "COMPLETED",
        Billed: "COMPLETED",
        Cancelled: "CANCELLED",
      };
      res.json({
        success: true,
        data: {
          serviceNumber: t.ticket_code,
          device: t.device_model || "Perangkat Servis",
          status: statusMap[t.status] || t.status,
          reportedIssue: t.activity_name,
          technicianNotes: t.latest_timeline_note || t.notes || "Sedang dalam penanganan tim teknisi Codeva.",
          estimatedCompletion: t.scheduled_at,
        },
      });
      return;
    }

    // 2. Fallback ke tabel legacy services (SRV-YYYY-XXXX)
    const rows = await query(
      `SELECT s.service_number, s.device_type, s.device_brand, s.device_model,
              s.reported_issue, s.technician_notes, s.current_status, s.estimated_completion,
              s.received_at, s.completed_at, c.name as customer_name
       FROM services s
       JOIN customers c ON s.customer_id = c.id
       WHERE UPPER(s.service_number) = UPPER($1)`,
      [serviceNumber]
    );

    if (rows.length === 0) {
      res.status(404).json({
        success: false,
        message: `Nomor servis ${serviceNumber} tidak ditemukan di sistem.`,
      });
      return;
    }

    const s = rows[0];
    res.json({
      success: true,
      data: {
        serviceNumber: s.service_number,
        device: `${s.device_brand} ${s.device_model}`,
        status: s.current_status,
        reportedIssue: s.reported_issue,
        technicianNotes: s.technician_notes,
        estimatedCompletion: s.estimated_completion,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function internalTriggerHandoff(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sessionId, reason } = req.body;
    if (!sessionId) {
      res.status(400).json({ success: false, message: "sessionId diperlukan." });
      return;
    }

    await query(
      `UPDATE conversations
       SET state = 'WAITING_AGENT', updated_at = NOW()
       WHERE external_user_id = $1`,
      [sessionId]
    );

    res.json({
      success: true,
      message: `Handoff berhasil diaktifkan untuk sesi ${sessionId}. Alasan: ${reason || "Permintaan eskalasi"}.`,
    });
  } catch (error) {
    next(error);
  }
}

export async function internalSearchAvailability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { date, categoryCode } = req.query;
    if (!date) {
      res.status(400).json({ success: false, message: "Parameter 'date' (YYYY-MM-DD) wajib disertakan." });
      return;
    }

    let categoryId: string | undefined;
    if (categoryCode) {
      const catRows = await query(
        `SELECT id FROM service_categories WHERE UPPER(code) = UPPER($1) AND is_active = TRUE`,
        [categoryCode]
      );
      if (catRows.length > 0) categoryId = catRows[0].id;
    }

    // Teruskan ke kalkulasi getAvailability
    req.query = { date: String(date), ...(categoryId ? { categoryId } : {}) };
    const { getAvailability } = await import("./availabilityController.ts");
    await getAvailability(req, res, next);
  } catch (error) {
    next(error);
  }
}

export async function internalGetFaqs(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { query: searchQuery } = req.query;
    let sql = `SELECT id, category, question, answer FROM faqs WHERE is_active = TRUE`;
    const params: any[] = [];
    if (searchQuery) {
      sql += ` AND (question ILIKE $1 OR answer ILIKE $1 OR category ILIKE $1)`;
      params.push(`%${searchQuery}%`);
    }
    sql += ` ORDER BY display_order ASC LIMIT 10`;
    const rows = await query(sql, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
}

