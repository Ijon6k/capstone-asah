import { describe, expect, it } from "bun:test";
import {
  bookingCreateSchema,
  bookingVerifySchema,
  technicianCreateSchema,
  technicianScheduleItemSchema,
  faqCreateSchema,
} from "../src/validators/index.ts";
import {
  timeToMinutes,
  minutesToTime,
  extractJakartaDateAndMinutes,
  mapBookingStatusToTicketStatus,
  mapTicketStatusToBookingStatus,
} from "../src/utils/ticketBookingSync.ts";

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

  it("Validasi Booking: Menerima payload super ringkas tanpa categoryId, deviceInfo, dan email", () => {
    const minimal = {
      customerName: "Siti Aminah",
      customerPhone: "081298765432",
      bookingDate: "2026-11-13",
      startTime: "19:30",
      reportedIssue: "Laptop sering mati mendadak saat main game",
    };
    const parsed = bookingCreateSchema.safeParse(minimal);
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

describe("Helper Sinkronisasi Tiket & Booking (ticketBookingSync)", () => {
  it("Konversi waktu timeToMinutes & minutesToTime akurat dan wrap 24 jam", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(timeToMinutes("14:00:00")).toBe(840);
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(0)).toBe("00:00");
    expect(minutesToTime(1470)).toBe("00:30");
    expect(minutesToTime(-30)).toBe("23:30");
  });

  it("extractJakartaDateAndMinutes mengonversi timestamp UTC ke zona WIB (Asia/Jakarta)", () => {
    // 07:00 UTC == 14:00 WIB pada tanggal yang sama
    const wibDay = extractJakartaDateAndMinutes("2026-11-12T07:00:00.000Z");
    expect(wibDay.dateStr).toBe("2026-11-12");
    expect(wibDay.startTime).toBe("14:00");
    expect(wibDay.startMinutes).toBe(840);

    // 18:30 UTC == 01:30 WIB hari berikutnya
    const nextDay = extractJakartaDateAndMinutes("2026-11-12T18:30:00.000Z");
    expect(nextDay.dateStr).toBe("2026-11-13");
    expect(nextDay.startTime).toBe("01:30");
    expect(nextDay.startMinutes).toBe(90);

    // Offset eksplisit +07:00 dipertahankan
    const explicitWib = extractJakartaDateAndMinutes("2026-11-13T16:45:00+07:00");
    expect(explicitWib.dateStr).toBe("2026-11-13");
    expect(explicitWib.startTime).toBe("16:45");
    expect(explicitWib.startMinutes).toBe(1005);
  });

  it("Pemetaan dua arah status booking <-> status tiket", () => {
    expect(mapBookingStatusToTicketStatus("PENDING")).toBe("Scheduled");
    expect(mapBookingStatusToTicketStatus("CONFIRMED")).toBe("Scheduled");
    expect(mapBookingStatusToTicketStatus("IN_PROGRESS")).toBe("In Progress");
    expect(mapBookingStatusToTicketStatus("COMPLETED")).toBe("Completed");
    expect(mapBookingStatusToTicketStatus("CANCELLED")).toBe("Cancelled");
    expect(mapBookingStatusToTicketStatus("REJECTED")).toBe("Cancelled");

    expect(mapTicketStatusToBookingStatus("Scheduled")).toBe("CONFIRMED");
    expect(mapTicketStatusToBookingStatus("In Progress")).toBe("IN_PROGRESS");
    expect(mapTicketStatusToBookingStatus("Ready for Pickup")).toBe("IN_PROGRESS");
    expect(mapTicketStatusToBookingStatus("Completed")).toBe("COMPLETED");
    expect(mapTicketStatusToBookingStatus("Billed")).toBe("COMPLETED");
    expect(mapTicketStatusToBookingStatus("Cancelled")).toBe("CANCELLED");
  });
});
