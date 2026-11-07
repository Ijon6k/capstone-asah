import { describe, expect, it } from "bun:test";
import {
  bookingCreateSchema,
  bookingVerifySchema,
  technicianCreateSchema,
  technicianScheduleItemSchema,
  faqCreateSchema,
} from "../src/validators/index.ts";

describe("Validasi Zod Modul Booking & Availability", () => {
  it("Validasi Booking: Menerima payload booking yang valid", () => {
    const valid = {
      customerName: "Raden Mas",
      customerPhone: "081298765432",
      customerEmail: "raden@example.com",
      categoryId: "c1000000-0000-0000-0000-000000000001",
      bookingDate: "2026-03-10",
      startTime: "10:00",
      deviceInfo: "ThinkPad T480",
      reportedIssue: "Keyboard beberapa tombol tidak merespon",
    };
    const parsed = bookingCreateSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("Validasi Booking: Menolak format waktu atau tanggal tidak valid", () => {
    const invalid = {
      customerName: "Raden Mas",
      customerPhone: "081298765432",
      categoryId: "c1000000-0000-0000-0000-000000000001",
      bookingDate: "10-03-2026", // Salah format
      startTime: "10-00", // Salah format
    };
    const parsed = bookingCreateSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });

  it("Validasi Nomor Booking: Memvalidasi nomor BKG-YYYYMMDD-XXXX", () => {
    const valid = {
      bookingNumber: "BKG-20260310-8842",
      phoneLast4: "5432",
    };
    const parsed = bookingVerifySchema.safeParse(valid);
    expect(parsed.success).toBe(true);

    const invalid = {
      bookingNumber: "BOOKING-99",
      phoneLast4: "5432",
    };
    expect(bookingVerifySchema.safeParse(invalid).success).toBe(false);
  });

  it("Validasi Jadwal Teknisi: Menolak dayOfWeek di luar 0-6", () => {
    const invalidDay = {
      dayOfWeek: 7,
      startTime: "09:00",
      endTime: "17:00",
      isActive: true,
    };
    expect(technicianScheduleItemSchema.safeParse(invalidDay).success).toBe(false);
  });

  it("Validasi FAQ: Menolak jika pertanyaan terlalu pendek", () => {
    const invalidFaq = {
      category: "Tarif",
      question: "Bi?",
      answer: "Biaya tergantung kerusakan unit.",
    };
    expect(faqCreateSchema.safeParse(invalidFaq).success).toBe(false);
  });
});
