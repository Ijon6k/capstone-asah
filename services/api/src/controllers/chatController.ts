import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { chatMessageSchema } from "../validators/index.ts";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://codeva_ai:8000";
const INTERNAL_KEY = process.env.INTERNAL_SERVICE_KEY || "secret_internal_key_change_me";

export async function handleChatMessage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = chatMessageSchema.parse(req.body);

    // Cari atau buat percakapan
    let convRows = await query(
      `SELECT id, state, assigned_admin_id FROM conversations WHERE external_user_id = $1`,
      [validated.sessionId]
    );

    let convId: string;
    let state = "AI_ACTIVE";

    if (convRows.length === 0) {
      const newConv = await query(
        `INSERT INTO conversations (channel, external_user_id, state)
         VALUES ('WEBCHAT', $1, 'AI_ACTIVE')
         RETURNING id, state`,
        [validated.sessionId]
      );
      convId = newConv[0].id;
    } else {
      convId = convRows[0].id;
      state = convRows[0].state;
    }

    // Simpan pesan masuk pelanggan
    await query(
      `INSERT INTO messages (conversation_id, sender_type, content)
       VALUES ($1, 'CUSTOMER', $2)`,
      [convId, validated.message]
    );

    // Perbarui waktu pesan terakhir
    await query(
      `UPDATE conversations SET last_message_at = NOW() WHERE id = $1`,
      [convId]
    );

    // Jika thread sedang dipegang staf admin
    if (state === "WAITING_AGENT" || state === "AGENT_ACTIVE") {
      res.json({
        success: true,
        data: {
          reply:
            "Pesan kamu sudah masuk ke antrean staf kami. Mohon tunggu sebentar ya, admin Codeva akan segera membalas di sini.",
          state,
          handoffTriggered: false,
        },
      });
      return;
    }

    // Deteksi cepat jika customer mengetik "0" atau minta orang langsung
    const lowerMsg = validated.message.trim().toLowerCase();
    if (
      lowerMsg === "0" ||
      lowerMsg.includes("bicara admin") ||
      lowerMsg.includes("hubungkan admin") ||
      lowerMsg.includes("operator manusia")
    ) {
      await query(
        `UPDATE conversations SET state = 'WAITING_AGENT', updated_at = NOW() WHERE id = $1`,
        [convId]
      );

      const handoffReply =
        "Baik, obrolan kamu langsung kami alihkan ke antrean staf admin Codeva ya. Mohon tunggu sebentar, kami segera menyapa kamu.";

      await query(
        `INSERT INTO messages (conversation_id, sender_type, content)
         VALUES ($1, 'SYSTEM', $2)`,
        [convId, handoffReply]
      );

      res.json({
        success: true,
        data: {
          reply: handoffReply,
          state: "WAITING_AGENT",
          handoffTriggered: true,
        },
      });
      return;
    }

    // Teruskan ke FastAPI AI Service
    let botReply =
      "Halo! Terima kasih sudah menghubungi Codeva ServiceHub. Ada yang bisa kami bantu seputar servis laptop kamu hari ini?";
    let handoffTriggered = false;

    try {
      const aiResponse = await fetch(`${AI_SERVICE_URL}/api/v1/chat/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Service-Key": INTERNAL_KEY,
        },
        body: JSON.stringify({
          sessionId: validated.sessionId,
          message: validated.message,
        }),
      });

      if (aiResponse.ok) {
        const aiJson: any = await aiResponse.json();
        if (aiJson && aiJson.data?.reply) {
          botReply = aiJson.data.reply;
          handoffTriggered = Boolean(aiJson.data.handoffTriggered);
        }
      } else {
        console.warn(`[AI Service Call] Status ${aiResponse.status}, menggunakan respons fallback santun.`);
        botReply =
          "Maaf, asisten AI sedang mengalami gangguan. Kamu tetap bisa melihat informasi layanan melalui [Halaman FAQ](/faq) atau mengecek jadwal teknisi melalui [Kalender Ketersediaan](/calendar). Ketik '0' jika ingin langsung dihubungkan dengan staf admin.";
      }
    } catch (aiErr: any) {
      console.warn(`[AI Service Call Error] ${aiErr.message}. Beralih ke fallback santun.`);
      botReply =
        "Maaf, asisten AI sedang mengalami gangguan. Kamu tetap bisa melihat informasi layanan melalui [Halaman FAQ](/faq) atau mengecek jadwal teknisi melalui [Kalender Ketersediaan](/calendar). Ketik '0' jika ingin langsung dihubungkan dengan staf admin.";
    }

    // Jika AI service meminta handoff
    if (handoffTriggered) {
      await query(
        `UPDATE conversations SET state = 'WAITING_AGENT', updated_at = NOW() WHERE id = $1`,
        [convId]
      );
      state = "WAITING_AGENT";
    }

    // Simpan respons balasan AI
    await query(
      `INSERT INTO messages (conversation_id, sender_type, content)
       VALUES ($1, 'AI', $2)`,
      [convId, botReply]
    );

    res.json({
      success: true,
      data: {
        reply: botReply,
        state,
        handoffTriggered,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getChatMessages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { sessionId } = req.params;
    const convRows = await query(
      `SELECT id, state FROM conversations WHERE external_user_id = $1`,
      [sessionId]
    );

    if (convRows.length === 0) {
      res.json({ success: true, data: { state: "AI_ACTIVE", messages: [] } });
      return;
    }

    const messages = await query(
      `SELECT id, sender_type, content, created_at
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [convRows[0].id]
    );

    res.json({
      success: true,
      data: {
        state: convRows[0].state,
        messages: messages.map((m: any) => ({
          id: m.id,
          senderType: m.sender_type,
          content: m.content,
          createdAt: m.created_at,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}
