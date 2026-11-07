import { describe, expect, it } from "bun:test";
import { trackingVerifySchema, complaintCreateSchema, chatMessageSchema } from "../src/validators/index.ts";

describe("Validasi Input Skema API (Zod)", () => {
  it("Validasi Tracking: Menerima format nomor servis dan 4 digit telepon yang benar", () => {
    const validData = {
      serviceNumber: "SRV-2026-0042",
      phoneLast4: "8821",
    };
    const parsed = trackingVerifySchema.safeParse(validData);
    expect(parsed.success).toBe(true);
  });

  it("Validasi Tracking: Menolak jika format nomor servis salah", () => {
    const invalidData = {
      serviceNumber: "NOTA-12345",
      phoneLast4: "8821",
    };
    const parsed = trackingVerifySchema.safeParse(invalidData);
    expect(parsed.success).toBe(false);
  });

  it("Validasi Tracking: Menolak jika digit telepon bukan 4 digit angka", () => {
    const invalidData = {
      serviceNumber: "SRV-2026-0042",
      phoneLast4: "882A",
    };
    const parsed = trackingVerifySchema.safeParse(invalidData);
    expect(parsed.success).toBe(false);
  });

  it("Validasi Komplain: Menerima pengajuan keluhan valid", () => {
    const validComplaint = {
      customerName: "Budi Santoso",
      customerPhone: "081234567890",
      category: "Kualitas Servis",
      description: "Layar laptop masih sering berkedip setelah diambil kemarin.",
    };
    const parsed = complaintCreateSchema.safeParse(validComplaint);
    expect(parsed.success).toBe(true);
  });

  it("Validasi Chat: Menerima pesan obrolan dengan sessionId", () => {
    const validChat = {
      sessionId: "ses_user_123",
      message: "Halo, toko buka jam berapa ya?",
    };
    const parsed = chatMessageSchema.safeParse(validChat);
    expect(parsed.success).toBe(true);
  });
});
