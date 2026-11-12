/**
 * Codeva Internal Integration Adapter
 * 
 * Mengelola antarmuka antara Codeva ServiceHub dan Sistem Internal Codeva.
 * Mendukung 3 mode operasi:
 * 1. STANDALONE (Default): Menggunakan database lokal ServiceHub PostgreSQL.
 * 2. INTERNAL_GATEWAY: Mengakses API Gateway resmi internal jika telah diotorisasi pemilik.
 * 3. INTEGRATION_UNAVAILABLE: Menampilkan status eksplisit bahwa sistem internal tidak terhubung,
 *    tanpa memfabrikasi data fiktif.
 */

import { query } from "../config/database.ts";

export type IntegrationMode = "STANDALONE" | "INTERNAL_GATEWAY";

export interface IntegrationStatus {
  mode: IntegrationMode;
  isGatewayConfigured: boolean;
  status: "ACTIVE_STANDALONE" | "CONNECTED_GATEWAY" | "INTEGRATION_UNAVAILABLE";
  message: string;
  lastChecked: string;
}

export interface SanitizedTrackingResult {
  serviceNumber: string;
  customerMaskedName: string;
  device: {
    type: string;
    brand: string;
    model: string;
    reportedIssue: string;
  };
  currentStatus: string;
  statusLabel: string;
  publicProgressNote: string;
  estimatedCompletion: string | null;
  receivedAt: string;
  completedAt: string | null;
  dataSource: "LOCAL_STANDALONE" | "INTERNAL_GATEWAY";
  history: Array<{
    status: string;
    label: string;
    publicNote: string | null;
    timestamp: string;
  }>;
}

const PUBLIC_STATUS_LABELS: Record<string, string> = {
  RECEIVED: "Perangkat Diterima di Outlet",
  DIAGNOSING: "Pemeriksaan & Diagnosa Masalah",
  WAITING_PARTS: "Menunggu Suku Cadang",
  IN_PROGRESS: "Pengerjaan Servis oleh Teknisi",
  TESTING: "Pengujian Kualitas & Fungsi",
  READY_FOR_PICKUP: "Selesai & Siap Diambil",
  COMPLETED: "Servis Telah Selesai Diambil",
  CANCELLED: "Servis Dibatalkan",
};

function maskCustomerName(name: string): string {
  if (!name) return "***";
  const parts = name.trim().split(/\s+/);
  return parts
    .map((part) => {
      if (part.length <= 2) return part[0] + "*";
      return part[0] + "*".repeat(part.length - 2) + part[part.length - 1];
    })
    .join(" ");
}

export class CodevaInternalAdapter {
  private static mode: IntegrationMode =
    process.env.INTERNAL_INTEGRATION_ENABLED === "true"
      ? "INTERNAL_GATEWAY"
      : "STANDALONE";
  private static gatewayUrl = process.env.INTERNAL_GATEWAY_URL || "";
  private static gatewayApiKey = process.env.INTERNAL_GATEWAY_API_KEY || "";

  /**
   * Mengembalikan status konfigurasi integrasi saat ini.
   */
  public static getIntegrationStatus(): IntegrationStatus {
    const isConfigured = Boolean(this.gatewayUrl && this.gatewayApiKey);
    const now = new Date().toISOString();

    if (this.mode === "INTERNAL_GATEWAY") {
      if (isConfigured) {
        return {
          mode: "INTERNAL_GATEWAY",
          isGatewayConfigured: true,
          status: "CONNECTED_GATEWAY",
          message: "Terhubung ke Codeva Internal API Gateway resmi.",
          lastChecked: now,
        };
      }
      return {
        mode: "INTERNAL_GATEWAY",
        isGatewayConfigured: false,
        status: "INTEGRATION_UNAVAILABLE",
        message:
          "Integrasi gateway internal diaktifkan namun URL / kredensial belum dikonfigurasi. Hubungi pemilik sistem.",
        lastChecked: now,
      };
    }

    return {
      mode: "STANDALONE",
      isGatewayConfigured: false,
      status: "ACTIVE_STANDALONE",
      message:
        "Beroperasi penuh dalam mode Mandiri (Standalone) menggunakan database PostgreSQL lokal ServiceHub.",
      lastChecked: now,
    };
  }

  /**
   * Mengambil data pelacakan servis yang telah disanitasi ketat.
   * Tidak pernah mengekspos: catatan internal teknisi, nomor HP lengkap, biaya teknisi, atau finansial.
   */
  public static async getSanitizedServiceTracking(
    serviceNumber: string,
    phoneLast4: string,
    clientIp?: string
  ): Promise<{ success: boolean; data?: SanitizedTrackingResult; error?: string; statusCode: number }> {
    // 1. Cek Mode Integrasi
    if (this.mode === "INTERNAL_GATEWAY" && this.gatewayUrl) {
      try {
        const response = await fetch(
          `${this.gatewayUrl}/api/v1/customer/tracking/${encodeURIComponent(serviceNumber)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${this.gatewayApiKey}`,
            },
            body: JSON.stringify({ phoneLast4 }),
            signal: AbortSignal.timeout(4000),
          }
        );

        if (response.ok) {
          const resJson = await response.json();
          // Log audit
          await this.logAudit("TRACKING_LOOKUP_GATEWAY", serviceNumber, clientIp);
          return {
            success: true,
            data: {
              ...resJson.data,
              dataSource: "INTERNAL_GATEWAY",
            },
            statusCode: 200,
          };
        }

        if (response.status === 404) {
          return {
            success: false,
            error: "Nomor servis atau 4 digit nomor telepon tidak sesuai pada sistem gateway.",
            statusCode: 404,
          };
        }
      } catch (gwErr) {
        console.warn("[Internal Gateway Unavailable] Beralih ke fallback database lokal:", gwErr);
      }
    }

    // 2. Cek Master Database service_tickets (Tiket Riil Toko Internal & Online Booking)
    const ticketRows = await query(
      `SELECT st.id, COALESCE(st.ticket_number, 'TKT-' || UPPER(SUBSTRING(st.id::text, 31, 6))) as ticket_code,
              b.booking_number,
              COALESCE(st.guest_name, m.name, 'Pelanggan') as customer_name,
              COALESCE(st.guest_phone, m.phone, '') as customer_phone,
              st.device_model, st.activity_name, st.notes, st.status,
              st.technician_name,
              st.created_at, st.updated_at, st.completed_at, st.scheduled_at
       FROM service_tickets st
       LEFT JOIN members m ON st.member_id = m.id
       LEFT JOIN bookings b ON st.booking_id = b.id
       WHERE UPPER(st.ticket_number) = UPPER($1)
          OR UPPER(b.booking_number) = UPPER($1)
          OR (st.ticket_number IS NULL AND 'TKT-' || UPPER(SUBSTRING(st.id::text, 31, 6)) = UPPER($1))
       LIMIT 1`,
      [serviceNumber]
    );

    if (ticketRows.length > 0) {
      const ticket = ticketRows[0];
      const cleanPhone = String(ticket.customer_phone || "").replace(/\D/g, "");
      if (!cleanPhone || !cleanPhone.endsWith(phoneLast4)) {
        return {
          success: false,
          error: "Nomor tanda terima atau 4 digit nomor telepon tidak sesuai. Mohon cek kembali nota kamu ya.",
          statusCode: 403,
        };
      }

      // Ambil linimasa dinamis dari ticket_timeline
      const timelineRows = await query(
        `SELECT title, note, status_snapshot as status, created_at
         FROM ticket_timeline
         WHERE ticket_id = $1
         ORDER BY created_at ASC`,
        [ticket.id]
      );

      const statusMap: Record<string, string> = {
        "Scheduled": "RECEIVED",
        "In Progress": "IN_PROGRESS",
        "Ready for Pickup": "READY_FOR_PICKUP",
        "Completed": "COMPLETED",
        "Billed": "COMPLETED",
        "Cancelled": "CANCELLED",
      };

      const normalizedStatus = statusMap[ticket.status] || ticket.status;

      let history = timelineRows.map((t: any) => ({
        status: statusMap[t.status] || t.status,
        label: t.title || PUBLIC_STATUS_LABELS[t.status] || t.status,
        publicNote: t.note || null,
        timestamp: t.created_at,
      }));

      // Jika belum ada timeline tersimpan, buatkan sintesis dari waktu buat dan update
      if (history.length === 0) {
        history.push({
          status: "RECEIVED",
          label: "Unit Diterima di Outlet Codeva",
          publicNote: `Aktivitas servis: ${ticket.activity_name}`,
          timestamp: ticket.created_at,
        });
        if (ticket.status !== "Scheduled") {
          history.push({
            status: normalizedStatus,
            label: PUBLIC_STATUS_LABELS[normalizedStatus] || ticket.status,
            publicNote: ticket.notes || "Unit dalam penanganan meja kerja teknisi.",
            timestamp: ticket.updated_at || ticket.created_at,
          });
        }
      }

      const sanitizedTicket: SanitizedTrackingResult = {
        serviceNumber: ticket.ticket_code,
        customerMaskedName: maskCustomerName(ticket.customer_name),
        device: {
          type: "Laptop / Gadget",
          brand: "Original",
          model: ticket.device_model || "Perangkat Servis",
          reportedIssue: ticket.activity_name + (ticket.notes ? ` (${ticket.notes})` : ""),
        },
        currentStatus: normalizedStatus,
        statusLabel: PUBLIC_STATUS_LABELS[normalizedStatus] || ticket.status,
        publicProgressNote: ticket.notes || "Pengerjaan sedang berlangsung sesuai standar operasional Codeva.",
        estimatedCompletion: ticket.scheduled_at,
        receivedAt: ticket.created_at,
        completedAt: ticket.completed_at,
        dataSource: "LOCAL_STANDALONE",
        history,
      };

      await this.logAudit("TRACKING_LOOKUP_SERVICE_TICKET", ticket.ticket_code, clientIp);

      return {
        success: true,
        data: sanitizedTicket,
        statusCode: 200,
      };
    }

    // 3. Fallback Legacy: Query Tabel services
    const rows = await query(
      `SELECT s.id, s.service_number, s.device_type, s.device_brand, s.device_model,
              s.reported_issue, s.current_status, s.estimated_completion,
              s.received_at, s.completed_at, c.name as customer_name, c.phone as customer_phone
       FROM services s
       JOIN customers c ON s.customer_id = c.id
       WHERE UPPER(s.service_number) = UPPER($1)`,
      [serviceNumber]
    );

    if (rows.length === 0) {
      return {
        success: false,
        error: "Nomor servis tidak ditemukan di sistem ServiceHub. Mohon periksa kembali nomor tanda terima kamu ya.",
        statusCode: 404,
      };
    }

    const service = rows[0];
    const cleanPhone = String(service.customer_phone || "").replace(/\D/g, "");
    if (!cleanPhone.endsWith(phoneLast4)) {
      return {
        success: false,
        error: "Nomor servis atau 4 digit nomor telepon tidak sesuai. Mohon cek kembali tanda terima kamu ya.",
        statusCode: 403,
      };
    }

    // Ambil linimasa status publik
    const historyRows = await query(
      `SELECT status, note, created_at
       FROM service_history
       WHERE service_id = $1
       ORDER BY created_at ASC`,
      [service.id]
    );

    // Sanitasi catatan untuk konsumsi publik (bukan scratchpad internal teknisi)
    const publicNote =
      service.current_status === "COMPLETED"
        ? "Unit telah selesai dikerjakan dan siap digunakan kembali."
        : service.current_status === "READY_FOR_PICKUP"
        ? "Pengerjaan telah selesai dan unit sudah siap diambil di outlet Codeva."
        : service.current_status === "WAITING_PARTS"
        ? "Menunggu kedatangan komponen pengganti resmi."
        : "Unit sedang dalam penanganan teknisi meja kerja sesuai standar operasional.";

    const sanitizedData: SanitizedTrackingResult = {
      serviceNumber: service.service_number,
      customerMaskedName: maskCustomerName(service.customer_name),
      device: {
        type: service.device_type,
        brand: service.device_brand,
        model: service.device_model,
        reportedIssue: service.reported_issue,
      },
      currentStatus: service.current_status,
      statusLabel: PUBLIC_STATUS_LABELS[service.current_status] || service.current_status,
      publicProgressNote: publicNote,
      estimatedCompletion: service.estimated_completion,
      receivedAt: service.received_at,
      completedAt: service.completed_at,
      dataSource: "LOCAL_STANDALONE",
      history: historyRows.map((h: any) => ({
        status: h.status,
        label: PUBLIC_STATUS_LABELS[h.status] || h.status,
        publicNote: h.note || null,
        timestamp: h.created_at,
      })),
    };

    // Log Audit
    await this.logAudit("TRACKING_LOOKUP_STANDALONE", serviceNumber, clientIp);

    return {
      success: true,
      data: sanitizedData,
      statusCode: 200,
    };
  }

  private static async logAudit(action: string, entityId: string, ipAddress?: string): Promise<void> {
    try {
      await query(
        `INSERT INTO audit_logs (action, entity_type, entity_id, actor_type, actor_id, details, ip_address)
         VALUES ($1, 'SERVICES', $2, 'CUSTOMER', 'PUBLIC_USER', $3, $4)`,
        [
          action,
          entityId,
          JSON.stringify({ timestamp: new Date().toISOString() }),
          ipAddress || "127.0.0.1",
        ]
      );
    } catch (e) {
      // Non-blocking error logging
      console.error("[Audit Log Error]", e);
    }
  }
}
