import crypto from "crypto";
import {
  getWhatsAppConfig,
  normalizeIndonesianPhone,
  safeTimingCompare,
} from "../../config/whatsapp.ts";
import type { NormalizedInboundMessage, WhatsAppSendResult } from "./types.ts";

export function verifyFonnteWebhookAuth(
  headers: Record<string, any>,
  queryParams: Record<string, any>
): boolean {
  const { fonnte } = getWhatsAppConfig();
  if (!fonnte.webhookSecret) return false;
  const provided = String(headers["x-webhook-secret"] || queryParams["token"] || "");
  return safeTimingCompare(provided, fonnte.webhookSecret);
}

export function parseFonnteWebhook(body: any): NormalizedInboundMessage[] {
  if (!body || typeof body !== "object") return [];

  const rawSender = String(body.sender || "").trim();
  if (!rawSender || rawSender.endsWith("@g.us")) return [];
  // Jika berasal dari grup (field member terisi), abaikan agar bot tidak membalas grup
  if (body.member && String(body.member).trim() !== "") return [];

  const phoneDigits = normalizeIndonesianPhone(rawSender);
  if (!phoneDigits) return [];

  const text = String(body.message || body.text || "").trim();
  const hasMedia = Boolean(body.url || body.filename);
  if (!text && !hasMedia) return [];

  const fallbackHash = crypto
    .createHash("sha256")
    .update(`${phoneDigits}:${body.timestamp || ""}:${text}`)
    .digest("hex")
    .slice(0, 24);
  const externalMessageId = String(body.inboxid || `fonnte:${fallbackHash}`);

  return [
    {
      provider: "fonnte",
      externalMessageId,
      senderId: phoneDigits,
      phoneDigits,
      replyChatId: phoneDigits,
      senderName: body.name ? String(body.name) : undefined,
      text,
      hasMedia,
    },
  ];
}

export async function sendFonnteTextMessage(toPhoneOrChatId: string, text: string): Promise<WhatsAppSendResult> {
  const { fonnte } = getWhatsAppConfig();
  if (!fonnte.token) {
    return {
      sent: false,
      provider: "fonnte",
      error: "FONNTE_TOKEN belum dikonfigurasi.",
    };
  }

  const target = normalizeIndonesianPhone(toPhoneOrChatId);
  if (!target) {
    return { sent: false, provider: "fonnte", error: "Nomor tujuan Fonnte tidak valid." };
  }

  try {
    const resp = await fetch(fonnte.apiUrl, {
      method: "POST",
      headers: {
        Authorization: fonnte.token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        target,
        message: text,
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data: any = await resp.json().catch(() => null);
    if (!resp.ok || data?.status === false) {
      return {
        sent: false,
        provider: "fonnte",
        error: data?.reason || data?.detail || `Fonnte HTTP ${resp.status}`,
      };
    }

    return {
      sent: true,
      provider: "fonnte",
      externalMessageId: Array.isArray(data?.id) ? String(data.id[0]) : undefined,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: "fonnte",
      error: err?.message || "Gagal menghubungi API Fonnte.",
    };
  }
}

