import { afterEach, describe, expect, it } from "bun:test";
import { trackingVerifySchema, complaintCreateSchema, chatMessageSchema } from "../src/validators/index.ts";
import { matchEnvAdminCredentials } from "../src/controllers/authController.ts";

const ENV_SNAPSHOT = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ENV_SNAPSHOT)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ENV_SNAPSHOT);
});

describe("Validasi Input Skema API (Zod)", () => {
  it("Validasi Tracking: Menerima format SRV, TKT, dan BKG dengan 4 digit telepon yang benar", () => {
    for (const sn of ["SRV-2026-0042", "SRV-2026-11-014", "TKT-7B29E1", "BKG-20261112-9647"]) {
      const parsed = trackingVerifySchema.safeParse({
        serviceNumber: sn,
        phoneLast4: "8821",
      });
      expect(parsed.success).toBe(true);
    }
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

describe("Otentikasi Admin Web Berbasis .env", () => {
  it("mencocokkan ADMIN_USERNAME / ADMIN_EMAIL dan ADMIN_PASSWORD secara aman", () => {
    process.env.ADMIN_USERNAME = "owner_cs";
    process.env.ADMIN_EMAIL = "owner@umkm.id";
    process.env.ADMIN_PASSWORD = "SuperStrongPassword!99";

    expect(matchEnvAdminCredentials("owner_cs", "SuperStrongPassword!99")).toMatchObject({
      configured: true,
      identifierMatches: true,
      passwordMatches: true,
    });

    expect(matchEnvAdminCredentials("OWNER@umkm.id", "SuperStrongPassword!99")).toMatchObject({
      configured: true,
      identifierMatches: true,
      passwordMatches: true,
    });

    expect(matchEnvAdminCredentials("owner_cs", "wrong")).toMatchObject({
      configured: true,
      identifierMatches: true,
      passwordMatches: false,
    });

    delete process.env.ADMIN_PASSWORD;
    expect(matchEnvAdminCredentials("owner_cs", "AdminPass123!").configured).toBe(false);
  });
});
