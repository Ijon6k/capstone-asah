import { query as defaultQuery } from "../config/database.ts";

export function timeToMinutes(timeStr: string): number {
  const parts = String(timeStr || "00:00").split(":").map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

export function minutesToTime(minutes: number): string {
  const safe = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

/**
 * Mengembalikan tanggal YYYY-MM-DD dan total menit sejak 00:00 pada zona waktu Asia/Jakarta.
 * Menggunakan Intl.DateTimeFormat agar tidak bergantung pada konfigurasi tzdata lokal OS/container.
 */
export function getJakartaNow(): { dateStr: string; minutesNow: number } {
  return extractJakartaDateAndMinutes(new Date());
}

export function extractJakartaDateAndMinutes(input: Date | string): {
  dateStr: string;
  startTime: string;
  startMinutes: number;
  minutesNow: number;
} {
  const dateObj = input instanceof Date ? input : new Date(input);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(dateObj);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || "00";

  const year = getPart("year");
  const month = getPart("month");
  const day = getPart("day");
  let hour = Number(getPart("hour"));
  if (hour === 24) hour = 0;
  const minute = Number(getPart("minute"));

  const dateStr = `${year}-${month}-${day}`;
  const startMinutes = hour * 60 + minute;
  const startTime = minutesToTime(startMinutes);

  return {
    dateStr,
    startTime,
    startMinutes,
    minutesNow: startMinutes,
  };
}

export const BOOKING_TO_TICKET_STATUS: Record<string, string> = {
  PENDING: "Scheduled",
  CONFIRMED: "Scheduled",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REJECTED: "Cancelled",
};

export const TICKET_TO_BOOKING_STATUS: Record<string, string> = {
  Scheduled: "CONFIRMED",
  "In Progress": "IN_PROGRESS",
  "Ready for Pickup": "IN_PROGRESS",
  Completed: "COMPLETED",
  Billed: "COMPLETED",
  Cancelled: "CANCELLED",
};

export function mapBookingStatusToTicketStatus(bookingStatus: string): string {
  return BOOKING_TO_TICKET_STATUS[bookingStatus] || "Scheduled";
}

export function mapTicketStatusToBookingStatus(ticketStatus: string): string {
  return TICKET_TO_BOOKING_STATUS[ticketStatus] || "CONFIRMED";
}

export interface QueryExecutor {
  (text: string, params?: any[]): Promise<any[]>;
}

/**
 * Menyelaraskan technician_id dan technician_name dari tabel master technicians.
 */
export async function resolveTechnicianIdentity(
  execQuery: QueryExecutor = defaultQuery,
  technicianId?: string | null,
  technicianName?: string | null
): Promise<{ id: string | null; fullName: string | null }> {
  const cleanId = technicianId ? String(technicianId).trim() : null;
  const cleanName = technicianName ? String(technicianName).trim() : null;

  if (cleanId) {
    const rows = await execQuery(
      `SELECT id, full_name FROM technicians WHERE id = $1 LIMIT 1`,
      [cleanId]
    );
    if (rows.length > 0) {
      return { id: rows[0].id, fullName: rows[0].full_name };
    }
  }

  if (cleanName) {
    const rows = await execQuery(
      `SELECT id, full_name FROM technicians WHERE LOWER(TRIM(full_name)) = LOWER($1) LIMIT 1`,
      [cleanName]
    );
    if (rows.length > 0) {
      return { id: rows[0].id, fullName: rows[0].full_name };
    }
    return { id: null, fullName: cleanName };
  }

  return { id: null, fullName: null };
}

/**
 * Menghasilkan kode tiket unik berformat TKT-XXXXXX yang belum ada di service_tickets.
 */
export async function generateUniqueTicketNumber(
  execQuery: QueryExecutor = defaultQuery,
  preferredCode?: string
): Promise<string> {
  if (preferredCode) {
    const existing = await execQuery(
      `SELECT 1 FROM service_tickets WHERE UPPER(ticket_number) = UPPER($1) LIMIT 1`,
      [preferredCode]
    );
    if (existing.length === 0) return preferredCode.toUpperCase();
  }

  for (let i = 0; i < 10; i++) {
    const suffix = Math.random().toString(36).substring(2, 8).toUpperCase().padEnd(6, "0");
    const candidate = `TKT-${suffix}`;
    const existing = await execQuery(
      `SELECT 1 FROM service_tickets WHERE UPPER(ticket_number) = UPPER($1) LIMIT 1`,
      [candidate]
    );
    if (existing.length === 0) return candidate;
  }

  return `TKT-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

