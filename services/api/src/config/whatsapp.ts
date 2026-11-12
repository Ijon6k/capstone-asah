import crypto from "crypto";

export type WhatsAppProviderName = "disabled" | "meta" | "waha" | "fonnte";

export interface WhatsAppConfig {
  provider: WhatsAppProviderName;
  meta: {
    apiVersion: string;
    phoneNumberId: string;
    accessToken: string;
    verifyToken: string;
    appSecret: string;
  };
  waha: {
    baseUrl: string;
    apiKey: string;
    session: string;
    webhookHmacKey: string;
    webhookSecret: string;
  };
  fonnte: {
    apiUrl: string;
    token: string;
    webhookSecret: string;
  };
}

const VALID_PROVIDERS = new Set<WhatsAppProviderName>(["disabled", "meta", "waha", "fonnte"]);

export function getWhatsAppConfig(): WhatsAppConfig {
  const rawProvider = String(process.env.WHATSAPP_PROVIDER || "disabled")
    .trim()
    .toLowerCase() as WhatsAppProviderName;

  const provider: WhatsAppProviderName = VALID_PROVIDERS.has(rawProvider) ? rawProvider : "disabled";

  return {
    provider,
    meta: {
      apiVersion: (process.env.WHATSAPP_API_VERSION || "v23.0").trim(),
      phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
      accessToken: (process.env.WHATSAPP_ACCESS_TOKEN || "").trim(),
      verifyToken: (process.env.WHATSAPP_VERIFY_TOKEN || "").trim(),
      appSecret: (process.env.WHATSAPP_APP_SECRET || "").trim(),
    },
    waha: {
      baseUrl: (process.env.WAHA_BASE_URL || "http://codeva_waha:3000").trim().replace(/\/+$/, ""),
      apiKey: (process.env.WAHA_API_KEY || "").trim(),
      session: (process.env.WAHA_SESSION || "default").trim(),
      webhookHmacKey: (process.env.WAHA_WEBHOOK_HMAC_KEY || process.env.WHATSAPP_HOOK_HMAC_KEY || "").trim(),
      webhookSecret: (process.env.WAHA_WEBHOOK_SECRET || "").trim(),
    },
    fonnte: {
      apiUrl: (process.env.FONNTE_API_URL || "https://api.fonnte.com/send").trim(),
      token: (process.env.FONNTE_TOKEN || "").trim(),
      webhookSecret: (process.env.FONNTE_WEBHOOK_SECRET || "").trim(),
    },
  };
}

/**
 * Menormalkan nomor telepon Indonesia ke digit MSISDN (contoh: 0812345 -> 62812345).
 */
export function normalizeIndonesianPhone(rawInput: string): string {
  const withoutSuffix = String(rawInput || "").split("@")[0];
  let digits = withoutSuffix.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  return digits;
}

/**
 * Perbandingan string konstan-waktu untuk token & signature HMAC.
 */
export function safeTimingCompare(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Menghitung HMAC hex atas raw body untuk validasi webhook Meta & WAHA.
 */
export function verifyHmacSignature(
  rawBody: Buffer | string | undefined,
  signatureHex: string,
  secret: string,
  algorithm: "sha256" | "sha512" = "sha256"
): boolean {
  if (!rawBody || !signatureHex || !secret) return false;
  const expected = crypto.createHmac(algorithm, secret).update(rawBody).digest("hex");
  return safeTimingCompare(signatureHex.trim().toLowerCase(), expected.toLowerCase());
}

