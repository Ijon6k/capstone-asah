import { z } from "zod";

export const trackingVerifySchema = z.object({
  serviceNumber: z
    .string()
    .trim()
    .regex(
      /^(SRV-[A-Z0-9-]+|TKT-[A-Z0-9]{4,12}|BKG-\d{8}-\d{4})$/i,
      "Format nomor tanda terima tidak sesuai (contoh: SRV-2026-0042, TKT-7B29E1, atau BKG-20261112-9647)"
    ),
  phoneLast4: z
    .string()
    .trim()
    .length(4, "Masukkan tepat 4 digit terakhir nomor telepon")
    .regex(/^\d{4}$/, "Hanya boleh berisi 4 digit angka"),
});

export const complaintCreateSchema = z.object({
  customerName: z.string().trim().min(2, "Nama minimal 2 karakter"),
  customerPhone: z
    .string()
    .trim()
    .min(9, "Nomor telepon minimal 9 digit")
    .max(16, "Nomor telepon maksimal 16 digit"),
  serviceNumber: z.string().trim().optional(),
  category: z.string().trim().min(2, "Pilih kategori keluhan"),
  description: z.string().trim().min(10, "Mohon jelaskan kendala servis minimal 10 karakter"),
  attachmentUrl: z.string().trim().optional(),
});

export const chatMessageSchema = z.object({
  sessionId: z.string().trim().min(1, "ID sesi obrolan wajib ada").max(100),
  message: z
    .string()
    .trim()
    .min(1, "Pesan tidak boleh kosong")
    .max(1500, "Pesan maksimal 1.500 karakter per kiriman"),
  customerPhone: z.string().trim().optional(),
  customerName: z.string().trim().optional(),
});

export const adminLoginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

export const adminReplySchema = z.object({
  content: z.string().trim().min(1, "Isi pesan balasan tidak boleh kosong"),
});

// ==========================================
// Kategori Layanan & Teknisi
// ==========================================
export const technicianCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Nama teknisi minimal 2 karakter"),
  email: z.string().trim().email("Format email teknisi tidak valid"),
  phone: z.string().trim().min(9, "Nomor telepon minimal 9 digit").max(20),
  title: z.string().trim().default("Teknisi Servis"),
  skills: z.array(z.string().trim()).default([]),
  maxDailyCapacity: z.coerce.number().int().min(1).max(20).default(6),
  isActive: z.boolean().default(true),
});

export const technicianUpdateSchema = technicianCreateSchema.partial();

export const technicianScheduleItemSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam mulai HH:mm (contoh: 09:00)"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam selesai HH:mm (contoh: 17:00)"),
  isActive: z.boolean().default(true),
});

export const technicianBreakSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam mulai HH:mm (contoh: 12:00)"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format jam selesai HH:mm (contoh: 13:00)"),
  label: z.string().trim().default("Istirahat Siang"),
});

export const technicianLeaveSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  reason: z.string().trim().min(3, "Alasan cuti minimal 3 karakter"),
});

// ==========================================
// Ketersediaan & Booking
// ==========================================
export const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  categoryId: z.string().uuid("ID kategori layanan tidak valid").optional(),
  technicianId: z.string().uuid("ID teknisi tidak valid").optional(),
});

export const calendarRangeQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2024).max(2030).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  categoryId: z.string().uuid().optional(),
});

export const bookingCreateSchema = z.object({
  customerName: z.string().trim().min(2, "Nama pelanggan minimal 2 karakter"),
  customerPhone: z.string().trim().min(9, "Nomor telepon minimal 9 digit").max(16),
  customerEmail: z.string().trim().email("Email tidak valid").optional().or(z.literal("")),
  categoryId: z.string().uuid("Kategori layanan tidak valid").optional(),
  technicianId: z.string().uuid("ID teknisi tidak valid").optional(),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD"),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format waktu HH:mm"),
  deviceInfo: z.string().trim().optional(),
  reportedIssue: z.string().trim().optional(),
  customerNotes: z.string().trim().optional(),
});

export const bookingVerifySchema = z.object({
  bookingNumber: z.string().trim().regex(/^BKG-\d{8}-\d{4}$/i, "Format nomor booking tidak valid (contoh: BKG-20260301-1234)"),
  phoneLast4: z.string().trim().length(4, "Masukkan tepat 4 digit nomor telepon"),
});

export const bookingCancelSchema = z.object({
  phoneLast4: z.string().trim().length(4, "Masukkan 4 digit nomor telepon untuk verifikasi"),
  reason: z.string().trim().optional(),
});

export const bookingStatusUpdateSchema = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "REJECTED"]),
  technicianId: z.string().uuid().optional(),
  notes: z.string().trim().optional(),
});

// ==========================================
// FAQ & Settings
// ==========================================
export const faqCreateSchema = z.object({
  category: z.string().trim().min(2, "Kategori FAQ minimal 2 karakter"),
  question: z.string().trim().min(5, "Pertanyaan minimal 5 karakter"),
  answer: z.string().trim().min(5, "Jawaban minimal 5 karakter"),
  isActive: z.boolean().default(true),
  displayOrder: z.coerce.number().int().default(0),
});

export const faqUpdateSchema = faqCreateSchema.partial();

export const settingsUpdateSchema = z.object({
  key: z.string().trim().min(1),
  value: z.any(),
  description: z.string().trim().optional(),
});
