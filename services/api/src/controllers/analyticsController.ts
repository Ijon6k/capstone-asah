import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";

export async function getOperationalAnalytics(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. Status Servis Agregat
    const serviceStatusRows = await query(`
      SELECT current_status, COUNT(*)::int as count
      FROM services
      GROUP BY current_status
    `);

    // 2. Distribusi Tipe Perangkat
    const deviceTypeRows = await query(`
      SELECT device_type, COUNT(*)::int as count
      FROM services
      GROUP BY device_type
      ORDER BY count DESC
    `);

    // 3. Distribusi Merek Perangkat
    const deviceBrandRows = await query(`
      SELECT device_brand, COUNT(*)::int as count
      FROM services
      GROUP BY device_brand
      ORDER BY count DESC
      LIMIT 6
    `);

    // 4. Ringkasan Reservasi Booking
    const bookingStatusRows = await query(`
      SELECT status, COUNT(*)::int as count
      FROM bookings
      GROUP BY status
    `);

    // 5. Beban Kerja & Kapasitas Teknisi Aktif
    const technicianWorkloadRows = await query(`
      SELECT t.id, t.full_name, t.title, t.max_daily_capacity,
             COUNT(b.id) FILTER (WHERE b.booking_date = CURRENT_DATE AND b.status IN ('CONFIRMED', 'IN_PROGRESS'))::int as today_active_bookings,
             COUNT(b.id) FILTER (WHERE b.booking_date >= CURRENT_DATE AND b.status IN ('CONFIRMED', 'IN_PROGRESS'))::int as upcoming_bookings
      FROM technicians t
      LEFT JOIN bookings b ON b.technician_id = t.id
      WHERE t.is_active = TRUE
      GROUP BY t.id
      ORDER BY t.full_name ASC
    `);

    // 6. Ringkasan Tiket Keluhan
    const complaintSummary = await query(`
      SELECT status, COUNT(*)::int as count
      FROM complaints
      GROUP BY status
    `);

    // Hitung total ringkasan
    const totalServices = serviceStatusRows.reduce((acc: number, curr: any) => acc + curr.count, 0);
    const totalBookings = bookingStatusRows.reduce((acc: number, curr: any) => acc + curr.count, 0);

    res.json({
      success: true,
      data: {
        summary: {
          totalServices,
          totalBookings,
          activeTechnicians: technicianWorkloadRows.length,
          totalComplaints: complaintSummary.reduce((acc: number, curr: any) => acc + curr.count, 0),
        },
        servicesByStatus: serviceStatusRows,
        devicesByType: deviceTypeRows,
        devicesByBrand: deviceBrandRows,
        bookingsByStatus: bookingStatusRows,
        technicianWorkloads: technicianWorkloadRows,
        complaintsByStatus: complaintSummary,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getModelsAndForecasts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. Ambil Metadata 4 Model
    const models = await query(`
      SELECT model_name, display_name, version, artifact_filename, status,
             dataset_source, feature_schema, target_definition, metrics, limitations, updated_at
      FROM model_metadata
      ORDER BY model_name ASC
    `);

    // 2. Ambil Hasil Peramalan Resmi dari Database
    const forecasts = await query(`
      SELECT f.id, f.model_name, f.forecast_type, f.target_entity,
             f.forecast_period_start, f.forecast_period_end,
             f.predicted_value, f.confidence_lower, f.confidence_upper,
             f.actual_value, f.is_synthetic, f.created_at
      FROM forecast_results f
      ORDER BY f.forecast_period_start ASC
    `);

    // Pisahkan berdasarkan jenis model
    const demandForecasts = forecasts.filter((f: any) => f.forecast_type === "SERVICE_DEMAND");
    const sparepartForecasts = forecasts.filter((f: any) => f.forecast_type === "SPAREPART_DEMAND");

    res.json({
      success: true,
      data: {
        models,
        serviceDemand: {
          isConfigured: demandForecasts.length > 0,
          status: models.find((m: any) => m.model_name === "service_demand_model")?.status || "UNCONFIGURED",
          horizon: "30 Hari Kedepan (Setelah Pelatihan)",
          forecasts: demandForecasts,
          emptyStateReason:
            demandForecasts.length === 0
              ? "Model peramalan permintaan servis (service_demand_model) belum dilatih karena menunggu data historis multi-bulan dari pemilik. Angka peramalan fiktif tidak ditampilkan di dashboard operasional."
              : null,
        },
        sparepartDemand: {
          isConfigured: sparepartForecasts.length > 0,
          status: models.find((m: any) => m.model_name === "sparepart_demand_model")?.status || "UNCONFIGURED",
          horizon: "Kuartal Berjalan",
          forecasts: sparepartForecasts,
          emptyStateReason:
            sparepartForecasts.length === 0
              ? "Model peramalan kebutuhan suku cadang (sparepart_demand_model) belum dilatih karena menunggu log pergantian sparepart dan inventori dari pemilik."
              : null,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getDurationModelStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const modelRows = await query(`
      SELECT * FROM model_metadata WHERE model_name = 'service_duration_model'
    `);
    const categories = await query(`
      SELECT id, code, name, duration_minutes, estimated_price_idr, is_active
      FROM service_categories
      ORDER BY duration_minutes ASC
    `);

    const modelInfo = modelRows[0] || {
      model_name: "service_duration_model",
      status: "UNCONFIGURED",
      limitations: "Menggunakan durasi baku kategori layanan (SLA operasional) sampai model regresi dilatih.",
    };

    res.json({
      success: true,
      data: {
        modelStatus: modelInfo.status,
        modelInfo,
        estimationStrategy: "DETERMINISTIC_SLA",
        isMlPredictiveActive: modelInfo.status === "READY" || modelInfo.status === "TRAINED",
        deterministicDurations: categories.map((c: any) => ({
          code: c.code,
          categoryName: c.name,
          standardDurationMinutes: c.duration_minutes,
          estimatedPriceIdr: c.estimated_price_idr,
          ruleSource: "Katalog Layanan Resmi Codeva",
        })),
        disclaimer:
          "Durasi saat ini dihitung secara deterministik berbasis standar kategori layanan laboratorium Codeva. Prediksi ML durasi servis per perangkat akan aktif secara dinamis setelah artefak model regresi terverifikasi dan diekspor ke sistem.",
      },
    });
  } catch (error) {
    next(error);
  }
}
