import {
  getWhatsAppConfig,
  normalizeIndonesianPhone,
  safeTimingCompare,
  verifyHmacSignature,
} from "../../config/whatsapp.ts";
import type { NormalizedInboundMessage, WhatsAppSendResult } from "./types.ts";

export function verifyWahaWebhookAuth(
  rawBody: Buffer | string | undefined,
  headers: Record<string, any>
): boolean {
  const { waha } = getWhatsAppConfig();

  // Prioritaskan verifikasi HMAC bawaan WAHA (X-Webhook-Hmac + X-Webhook-Hmac-Algorithm)
  if (waha.webhookHmacKey) {
    const sig = String(headers["x-webhook-hmac"] || "");
    const rawAlgo = String(headers["x-webhook-hmac-algorithm"] || "sha512").toLowerCase();
    const algorithm: "sha256" | "sha512" = rawAlgo === "sha256" ? "sha256" : "sha512";
    return verifyHmacSignature(rawBody, sig, waha.webhookHmacKey, algorithm);
  }

  // Fallback header rahasia custom jika dikonfigurasi
  if (waha.webhookSecret) {
    const provided = String(headers["x-webhook-secret"] || "");
    return safeTimingCompare(provided, waha.webhookSecret);
  }

  return false;
}

export function toWahaChatId(target: string): string {
  const trimmed = String(target || "").trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed;
  const digits = normalizeIndonesianPhone(trimmed);
  return digits ? `${digits}@c.us` : "";
}

export function parseWahaWebhook(body: any): NormalizedInboundMessage[] {
  if (!body || typeof body !== "object") return [];

  const eventName = String(body.event || "");
  if (eventName !== "message" && eventName !== "message.any") {
    return [];
  }

  const p = body.payload;
  if (!p || p.fromMe === true) return [];

  const rawFrom = String(p.from || "").trim();
  const rawChatId = String(p.chatId || p._data?.Info?.Chat || "").trim();
  if (!rawFrom) return [];

  // Abaikan grup (@g.us), saluran (@newsletter), story/broadcast (@broadcast), atau pesan ber-participant
  const isNonPersonalJid = (jid: string) =>
    jid.endsWith("@g.us") || jid.endsWith("@broadcast") || jid.endsWith("@newsletter");

  if (
    isNonPersonalJid(rawFrom) ||
    isNonPersonalJid(rawChatId) ||
    Boolean(p.participant) ||
    p._data?.Info?.IsGroup === true
  ) {
    return [];
  }

  // Tangani WhatsApp Multi-Device LID bila nomor PN tersedia pada metadata payload
  const altPn =
    p._data?.Info?.SenderAlt ||
    p._data?.key?.senderPn ||
    p._data?.senderPn ||
    "";
  const isLid = rawFrom.endsWith("@lid");
  const phoneDigits = isLid
    ? normalizeIndonesianPhone(String(altPn))
    : normalizeIndonesianPhone(rawFrom);

  const senderId = phoneDigits || rawFrom;
  const replyChatId = phoneDigits ? `${phoneDigits}@c.us` : rawFrom;
  const externalMessageId = String(p.id || `waha:${senderId}:${p.timestamp || Date.now()}`);
  const text = String(p.body || "").trim();
  const hasMedia = Boolean(p.hasMedia);

  if (!text && !hasMedia) return [];

  return [
    {
      provider: "waha",
      externalMessageId,
      senderId,
      phoneDigits,
      replyChatId,
      senderName: p._data?.notifyName || p.notifyName || undefined,
      text,
      hasMedia,
    },
  ];
}

export async function sendWahaTextMessage(chatIdOrPhone: string, text: string): Promise<WhatsAppSendResult> {
  const { waha } = getWhatsAppConfig();
  const chatId = toWahaChatId(chatIdOrPhone);

  if (!chatId) {
    return { sent: false, provider: "waha", error: "Chat ID / nomor tujuan WAHA kosong." };
  }

  const endpoint = `${waha.baseUrl}/api/sendText`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (waha.apiKey) {
    headers["X-Api-Key"] = waha.apiKey;
  }

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        session: waha.session || "default",
        chatId,
        text,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      return {
        sent: false,
        provider: "waha",
        error: data?.message || data?.error || `WAHA HTTP ${resp.status}`,
      };
    }

    return {
      sent: true,
      provider: "waha",
      externalMessageId: data?.id || data?.key?.id,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: "waha",
      error: err?.message || "Gagal menghubungi container WAHA.",
    };
  }
}

