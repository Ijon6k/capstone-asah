import {
  getWhatsAppConfig,
  normalizeIndonesianPhone,
  safeTimingCompare,
  verifyHmacSignature,
} from "../../config/whatsapp.ts";
import type { NormalizedInboundMessage, WhatsAppSendResult } from "./types.ts";

export function verifyMetaWebhookChallenge(queryParams: Record<string, any>): {
  ok: boolean;
  challenge?: string;
} {
  const { meta } = getWhatsAppConfig();
  const mode = String(queryParams["hub.mode"] || "");
  const token = String(queryParams["hub.verify_token"] || "");
  const challenge = String(queryParams["hub.challenge"] || "");

  if (mode === "subscribe" && meta.verifyToken && safeTimingCompare(token, meta.verifyToken)) {
    return { ok: true, challenge };
  }
  return { ok: false };
}

export function verifyMetaSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined
): boolean {
  const { meta } = getWhatsAppConfig();
  if (!meta.appSecret || !signatureHeader) return false;
  const match = /^sha256=([0-9a-fA-F]+)$/.exec(signatureHeader.trim());
  if (!match) return false;
  return verifyHmacSignature(rawBody, match[1], meta.appSecret, "sha256");
}

export function parseMetaWebhook(body: any): NormalizedInboundMessage[] {
  if (!body || body.object !== "whatsapp_business_account" || !Array.isArray(body.entry)) {
    return [];
  }

  const results: NormalizedInboundMessage[] = [];

  for (const entry of body.entry) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      if (change?.field !== "messages") continue;
      const value = change.value || {};
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const contactName = contacts[0]?.profile?.name || undefined;
      const messages = Array.isArray(value.messages) ? value.messages : [];

      for (const msg of messages) {
        if (!msg?.id || !msg?.from) continue;
        const phoneDigits = normalizeIndonesianPhone(String(msg.from));
        if (!phoneDigits) continue;

        const msgType = String(msg.type || "text");
        const text =
          msgType === "text"
            ? String(msg.text?.body || "").trim()
            : msgType === "button"
            ? String(msg.button?.text || "").trim()
            : msgType === "interactive"
            ? String(
                msg.interactive?.button_reply?.title ||
                  msg.interactive?.list_reply?.title ||
                  ""
              ).trim()
            : "";

        results.push({
          provider: "meta",
          externalMessageId: String(msg.id),
          senderId: phoneDigits,
          phoneDigits,
          replyChatId: phoneDigits,
          senderName: contactName,
          text,
          hasMedia: msgType !== "text" && msgType !== "button" && msgType !== "interactive",
        });
      }
    }
  }

  return results;
}

export async function sendMetaTextMessage(toPhoneOrChatId: string, text: string): Promise<WhatsAppSendResult> {
  const { meta } = getWhatsAppConfig();
  if (!meta.phoneNumberId || !meta.accessToken) {
    return {
      sent: false,
      provider: "meta",
      error: "WHATSAPP_PHONE_NUMBER_ID atau WHATSAPP_ACCESS_TOKEN belum dikonfigurasi.",
    };
  }

  const recipient = normalizeIndonesianPhone(toPhoneOrChatId);
  if (!recipient) {
    return { sent: false, provider: "meta", error: "Nomor tujuan WhatsApp tidak valid." };
  }

  const endpoint = `https://graph.facebook.com/${meta.apiVersion}/${meta.phoneNumberId}/messages`;

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${meta.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: {
          preview_url: false,
          body: text,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    const data: any = await resp.json().catch(() => null);
    if (!resp.ok) {
      return {
        sent: false,
        provider: "meta",
        error: data?.error?.message || `Meta Graph API HTTP ${resp.status}`,
      };
    }

    return {
      sent: true,
      provider: "meta",
      externalMessageId: data?.messages?.[0]?.id,
    };
  } catch (err: any) {
    return {
      sent: false,
      provider: "meta",
      error: err?.message || "Gagal menghubungi Meta Graph API.",
    };
  }
}

