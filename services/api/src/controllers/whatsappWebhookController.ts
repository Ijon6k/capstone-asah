import type { Request, Response } from "express";
import { query } from "../config/database.ts";
import { getWhatsAppConfig } from "../config/whatsapp.ts";
import {
  parseFonnteWebhook,
  verifyFonnteWebhookAuth,
} from "../integrations/whatsapp/fonnteProvider.ts";
import {
  parseMetaWebhook,
  verifyMetaSignature,
  verifyMetaWebhookChallenge,
} from "../integrations/whatsapp/metaProvider.ts";
import type { NormalizedInboundMessage } from "../integrations/whatsapp/types.ts";
import {
  parseWahaWebhook,
  verifyWahaWebhookAuth,
} from "../integrations/whatsapp/wahaProvider.ts";
import { sendWhatsAppMessage } from "../integrations/whatsapp/whatsappService.ts";
import {
  whatsappSenderHourLimiter,
  whatsappSenderMinuteLimiter,
} from "../middleware/rateLimit.ts";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://codeva_ai:8000";
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "secret_internal_key_change_me";

async function tryLinkCustomer(phoneDigits: string): Promise<string | null> {
  if (!phoneDigits) return null;
  const localZero = phoneDigits.startsWith("62") ? `0${phoneDigits.slice(2)}` : phoneDigits;
  const rows = await query(
    `SELECT id FROM customers
     WHERE REGEXP_REPLACE(phone, '[^0-9]', '', 'g') IN ($1, $2)
     LIMIT 1`,
    [phoneDigits, localZero]
  );
  return rows[0]?.id || null;
}

export type WhatsAppCommand = "RESET" | "HELP" | "HANDOFF" | null;

const WA_EXACT_HANDOFF_TOKENS = new Set([
  "0",
  "admin",
  "cs",
  "operator",
  "customer service",
  "staf admin",
  "hubungkan admin",
  "bicara admin",
  "agent",
]);

const WA_EXPLICIT_HANDOFF_REGEX =
  /\b(?:bicara|ngobrol|chat|sambung(?:kan)?|hubung(?:kan|i)?|alih(?:kan)?|oper|minta|cari|panggil)\b(?:\s+\w+){0,2}\s+\b(?:admin|cs|customer service|operator|staf|staff|manusia|orang)\b|\b(?:ngobrol langsung|operator manusia|staf admin|minta bantuan admin|bicara dengan orang)\b/;

const WA_RESET_TOKENS = new Set([
  "/reset",
  "!reset",
  "?reset",
  "#reset",
  "reset",
  "reset sesi",
  "/start",
  "kembali ke ai",
  "kembali ke bot",
  "kembali bot",
]);

const WA_HELP_TOKENS = new Set([
  "/help",
  "!help",
  "?help",
  "help",
  "?",
  "/menu",
  "!menu",
  "menu",
  "panduan",
]);

/**
 * Mengenali perintah cepat WhatsApp (/reset, /help, handoff eksplisit) tanpa mengganggu chat normal.
 */
export function parseWhatsAppCommand(text: string, state: string = "AI_ACTIVE"): WhatsAppCommand {
  const trimmed = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (!trimmed) return null;
  const bare = trimmed.replace(/[!?.,~]+$/g, "").trim();

  if (WA_RESET_TOKENS.has(trimmed) || (state === "WAITING_AGENT" && (bare === "batal" || bare === "cancel"))) {
    return "RESET";
  }

  if (WA_HELP_TOKENS.has(trimmed)) {
    return "HELP";
  }

  if (WA_EXACT_HANDOFF_TOKENS.has(bare) || WA_EXPLICIT_HANDOFF_REGEX.test(bare)) {
    return "HANDOFF";
  }

  return null;
}

function buildWhatsAppHelpMessage(state: string): string {
  const statusLabel =
    state === "WAITING_AGENT" || state === "AGENT_ACTIVE"
      ? "Menunggu / Terhubung dengan Admin (ketik /reset untuk kembali ke AI)"
      : "Asisten AI Aktif";

  return (
    `*Panduan Chat WhatsApp Codeva ServiceHub* 🛠️\n\n` +
    `Status sesi: *${statusLabel}*\n\n` +
    `Yang bisa langsung kamu tanyakan:\n` +
    `1. *Cek Jadwal & Antrean*: mis. _"Apakah besok ada jadwal kosong?"_\n` +
    `2. *Lacak Status Servis*: kirim nomor nota (mis. \`TKT-...\`, \`BKG-...\`, atau \`SRV-...\`)\n` +
    `3. *Tanya Biaya, Garansi & SOP*: tulis keluhan laptop kamu langsung\n\n` +
    `*Perintah Cepat:*\n` +
    `• *0* atau *admin* — Sambungkan ke staf admin manusia\n` +
    `• */reset* — Reset sesi / kembali ke Asisten AI\n` +
    `• */help* atau *?* — Tampilkan panduan ini`
  );
}

async function saveAndSendBotReply(
  convId: string,
  senderType: "AI" | "SYSTEM",
  content: string,
  msg: NormalizedInboundMessage
): Promise<void> {
  await query(
    `INSERT INTO messages (conversation_id, sender_type, content, metadata)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [convId, senderType, content, JSON.stringify({ provider: msg.provider, replyChatId: msg.replyChatId })]
  );

  const sendResult = await sendWhatsAppMessage(msg.replyChatId, content, msg.provider);
  if (!sendResult.sent) {
    console.warn(`[WhatsApp Send Warning] (${msg.provider}) ${sendResult.error}`);
  }
}

/**
 * Memproses satu pesan WhatsApp masuk dari provider mana pun (Meta, WAHA, Fonnte).
 */
export async function processInboundWhatsAppMessage(msg: NormalizedInboundMessage): Promise<void> {
  // 1. Deduplikasi event agar retry webhook tidak memicu balasan ganda
  const dedupRows = await query(
    `INSERT INTO processed_webhook_events (event_id, provider)
     VALUES ($1, $2)
     ON CONFLICT (provider, event_id) DO NOTHING
     RETURNING id`,
    [msg.externalMessageId, msg.provider]
  );
  if (dedupRows.length === 0) {
    return;
  }

  // 2. Cari atau buat thread percakapan WHATSAPP
  const convRows = await query(
    `SELECT id, state FROM conversations
     WHERE channel = 'WHATSAPP' AND external_user_id = $1
     LIMIT 1`,
    [msg.senderId]
  );

  let convId: string;
  let state = "AI_ACTIVE";

  if (convRows.length === 0) {
    const customerId = await tryLinkCustomer(msg.phoneDigits);
    const created = await query(
      `INSERT INTO conversations (channel, external_user_id, customer_id, state)
       VALUES ('WHATSAPP', $1, $2, 'AI_ACTIVE')
       RETURNING id, state`,
      [msg.senderId, customerId]
    );
    convId = created[0].id;
    state = created[0].state;
  } else {
    convId = convRows[0].id;
    state = convRows[0].state;
    // Jika sesi sebelumnya sudah RESOLVED, buka ulang untuk AI saat pelanggan chat lagi
    if (state === "RESOLVED") {
      await query(
        `UPDATE conversations SET state = 'AI_ACTIVE', assigned_admin_id = NULL, updated_at = NOW() WHERE id = $1`,
        [convId]
      );
      state = "AI_ACTIVE";
    }
  }

  const storedContent = msg.text || "[Pelanggan mengirim lampiran/media]";
  const msgMetadata = JSON.stringify({
    provider: msg.provider,
    externalMessageId: msg.externalMessageId,
    replyChatId: msg.replyChatId,
    senderName: msg.senderName || null,
    hasMedia: msg.hasMedia,
  });

  await query(
    `INSERT INTO messages (conversation_id, sender_type, content, metadata)
     VALUES ($1, 'CUSTOMER', $2, $3::jsonb)`,
    [convId, storedContent, msgMetadata]
  );

  await query(
    `UPDATE conversations SET last_message_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [convId]
  );

  // 3. Perintah cepat WA (/reset, /help, ?) selalu diproses meski sesi sedang dipegang admin
  const command = parseWhatsAppCommand(msg.text, state);

  if (command === "RESET") {
    await query(
      `UPDATE conversations SET state = 'AI_ACTIVE', assigned_admin_id = NULL, updated_at = NOW() WHERE id = $1`,
      [convId]
    );
    const resetReply =
      "Sesi obrolan telah di-reset ke *Asisten AI Codeva* 🤖\n\n" +
      "Sekarang bot aktif kembali untuk bantu cek jadwal, lacak tiket servis, atau jawab pertanyaan.\n" +
      "• Ketik */help* untuk daftar perintah\n" +
      "• Ketik *0* kapan saja untuk terhubung ke staf admin";
    await saveAndSendBotReply(convId, "SYSTEM", resetReply, msg);
    return;
  }

  if (command === "HELP") {
    await saveAndSendBotReply(convId, "SYSTEM", buildWhatsAppHelpMessage(state), msg);
    return;
  }

  // 4. Jika sedang dipegang/menunggu admin manusia, jangan balas dengan AI
  if (state === "WAITING_AGENT" || state === "AGENT_ACTIVE") {
    return;
  }

  // 5. Tangani media tanpa teks secara sopan
  if (!msg.text && msg.hasMedia) {
    const mediaNotice =
      "Terima kasih telah mengirim lampiran. Saat ini asisten otomatis baru mendukung pesan teks. Silakan tulis keluhan laptop kamu, kirim kode nota (contoh: TKT-7B29E1), atau ketik *0* untuk terhubung dengan staf admin.";
    await saveAndSendBotReply(convId, "AI", mediaNotice, msg);
    return;
  }

  // 6. Deteksi permintaan handoff eksplisit ke admin manusia
  if (command === "HANDOFF") {
    const handoffReply =
      "Baik, obrolan WhatsApp kamu langsung kami sambungkan ke antrean staf admin Codeva. Mohon tunggu sebentar, admin kami akan segera membalas di chat ini.\n\n" +
      "_Jika ingin membatalkan & kembali ke Asisten AI, ketik */reset* atau *batal*._";
    await query(
      `UPDATE conversations SET state = 'WAITING_AGENT', updated_at = NOW() WHERE id = $1`,
      [convId]
    );
    await saveAndSendBotReply(convId, "SYSTEM", handoffReply, msg);
    return;
  }

  // 7. Batas laju per nomor WhatsApp untuk mencegah spam token AI & kuota WA
  const now = Date.now();
  const minLimit = whatsappSenderMinuteLimiter.consume(msg.senderId, now);
  const hourLimit = minLimit.allowed
    ? whatsappSenderHourLimiter.consume(msg.senderId, now)
    : null;

  if (!minLimit.allowed || (hourLimit && !hourLimit.allowed)) {
    const activeLimiter = !minLimit.allowed ? whatsappSenderMinuteLimiter : whatsappSenderHourLimiter;
    const waitSeconds = !minLimit.allowed ? minLimit.retryAfterSeconds : (hourLimit?.retryAfterSeconds || 60);
    if (activeLimiter.shouldSendCooldownNotice(msg.senderId, now)) {
      const cooldownReply =
        `Pesan masuk terlalu cepat 🙏 Mohon tunggu sekitar ${waitSeconds} detik sebelum chat ke Asisten AI lagi, ` +
        `atau ketik *0* jika butuh bicara langsung dengan staf admin.`;
      await saveAndSendBotReply(convId, "SYSTEM", cooldownReply, msg);
    }
    return;
  }

  // 8. Panggil FastAPI AI Service dengan channel="WHATSAPP" (pangkas panjang teks maks 1.500 karakter)
  const boundedMessage = msg.text.slice(0, 1500);
  let botReply =
    "Halo! Terima kasih sudah menghubungi Codeva ServiceHub. Silakan tulis keluhan laptop kamu, tanyakan jadwal servis, kirim kode nota (TKT-.../BKG-.../SRV-...), atau ketik *0* untuk bicara dengan admin.";
  let handoffTriggered = false;

  try {
    const aiResp = await fetch(`${AI_SERVICE_URL}/api/v1/chat/process`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Service-Key": INTERNAL_KEY,
      },
      body: JSON.stringify({
        sessionId: msg.senderId,
        message: boundedMessage,
        channel: "WHATSAPP",
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (aiResp.ok) {
      const aiJson: any = await aiResp.json();
      if (aiJson?.data?.reply) {
        botReply = aiJson.data.reply;
        handoffTriggered = Boolean(aiJson.data.handoffTriggered);
      }
    }
  } catch (err: any) {
    console.warn(`[WhatsApp AI Fallback] ${err?.message || "AI call failed"}`);
  }

  if (handoffTriggered) {
    await query(
      `UPDATE conversations SET state = 'WAITING_AGENT', updated_at = NOW() WHERE id = $1`,
      [convId]
    );
  }

  await saveAndSendBotReply(convId, "AI", botReply, msg);
}

function dispatchMessagesAsync(messages: NormalizedInboundMessage[]): void {
  for (const msg of messages) {
    processInboundWhatsAppMessage(msg).catch((err) => {
      console.error("[WhatsApp Webhook Background Error]:", err?.message || err);
    });
  }
}

// ==============================================================================
// ROUTE HANDLERS PER PROVIDER
// ==============================================================================

/**
 * GET /api/v1/webhooks/whatsapp — Handshake verifikasi Webhook Meta Cloud API
 */
export function verifyMetaWebhook(req: Request, res: Response): void {
  const check = verifyMetaWebhookChallenge(req.query);
  if (check.ok && check.challenge !== undefined) {
    res.status(200).send(check.challenge);
    return;
  }
  res.sendStatus(403);
}

/**
 * POST /api/v1/webhooks/whatsapp — Penerima event pesan Meta Cloud API
 */
export function handleMetaWebhook(req: Request, res: Response): void {
  const rawBody = (req as any).rawBody as Buffer | undefined;
  const sig = req.headers["x-hub-signature-256"] as string | undefined;

  if (!verifyMetaSignature(rawBody, sig)) {
    res.status(401).json({ success: false, message: "Signature Meta tidak valid." });
    return;
  }

  const config = getWhatsAppConfig();
  if (config.provider !== "meta") {
    res.status(200).json({ success: true, ignored: true, activeProvider: config.provider });
    return;
  }

  const messages = parseMetaWebhook(req.body);
  res.status(200).send("EVENT_RECEIVED");
  if (messages.length > 0) {
    dispatchMessagesAsync(messages);
  }
}

/**
 * POST /api/v1/webhooks/waha — Penerima event pesan WAHA (WhatsApp HTTP API)
 */
export function handleWahaWebhook(req: Request, res: Response): void {
  const rawBody = (req as any).rawBody as Buffer | undefined;
  if (!verifyWahaWebhookAuth(rawBody, req.headers)) {
    res.status(401).json({ success: false, message: "Autentikasi webhook WAHA tidak valid." });
    return;
  }

  const config = getWhatsAppConfig();
  if (config.provider !== "waha") {
    res.status(200).json({ success: true, ignored: true, activeProvider: config.provider });
    return;
  }

  const messages = parseWahaWebhook(req.body);
  res.status(200).json({ success: true, queued: messages.length });
  if (messages.length > 0) {
    dispatchMessagesAsync(messages);
  }
}

/**
 * POST /api/v1/webhooks/fonnte — Penerima event pesan Fonnte Gateway
 */
export function handleFonnteWebhook(req: Request, res: Response): void {
  if (!verifyFonnteWebhookAuth(req.headers, req.query)) {
    res.status(401).json({ success: false, message: "Token webhook Fonnte tidak valid." });
    return;
  }

  const config = getWhatsAppConfig();
  if (config.provider !== "fonnte") {
    res.status(200).json({ success: true, ignored: true, activeProvider: config.provider });
    return;
  }

  const messages = parseFonnteWebhook(req.body);
  res.status(200).json({ success: true, queued: messages.length });
  if (messages.length > 0) {
    dispatchMessagesAsync(messages);
  }
}

