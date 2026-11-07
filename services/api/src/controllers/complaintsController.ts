import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { complaintCreateSchema } from "../validators/index.ts";

export async function createComplaint(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = complaintCreateSchema.parse(req.body);

    // Cari atau buat pelanggan baru berdasarkan nomor telepon
    const phoneClean = validated.customerPhone.replace(/\D/g, "");
    let customerRows = await query(
      `SELECT id FROM customers WHERE phone = $1`,
      [phoneClean]
    );

    let customerId: string;
    if (customerRows.length === 0) {
      const newCust = await query(
        `INSERT INTO customers (name, phone) VALUES ($1, $2) RETURNING id`,
        [validated.customerName, phoneClean]
      );
      customerId = newCust[0].id;
    } else {
      customerId = customerRows[0].id;
    }

    // Jika ada nomor servis, cari ID servis terkait
    let serviceId: string | null = null;
    if (validated.serviceNumber) {
      const srvRows = await query(
        `SELECT id FROM services WHERE UPPER(service_number) = UPPER($1)`,
        [validated.serviceNumber]
      );
      if (srvRows.length > 0) {
        serviceId = srvRows[0].id;
      }
    }

    // Buat nomor tiket unik: CMP-YYYYMMDD-XXXX
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    const ticketNumber = `CMP-${todayStr}-${randomHex}`;

    const inserted = await query(
      `INSERT INTO complaints (ticket_number, customer_id, service_id, category, description, attachment_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'SUBMITTED')
       RETURNING id, ticket_number, status, created_at`,
      [
        ticketNumber,
        customerId,
        serviceId,
        validated.category,
        validated.description,
        validated.attachmentUrl || null,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Keluhan kamu sudah berhasil kami catat. Tim Codeva akan segera menindaklanjutinya ya.",
      data: {
        ticketNumber: inserted[0].ticket_number,
        status: inserted[0].status,
        createdAt: inserted[0].created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}
