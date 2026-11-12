import type { Request, Response, NextFunction } from "express";
import { query } from "../config/database.ts";
import { sendWhatsAppMessage } from "../integrations/whatsapp/whatsappService.ts";
import { adminReplySchema } from "../validators/index.ts";

// 1. Ambil daftar percakapan pelanggan (urut waktu terbaru)
export async function listConversations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rows = await query(
      `SELECT c.id, c.channel, c.external_user_id, c.state, c.last_message_at,
              c.assigned_admin_id, a.full_name as assigned_admin_name,
              (
                SELECT content FROM messages
                WHERE conversation_id = c.id
                ORDER BY created_at DESC LIMIT 1
              ) as last_message_content
       FROM conversations c
       LEFT JOIN admins a ON c.assigned_admin_id = a.id
       ORDER BY c.last_message_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      data: rows.map((r: any) => ({
        id: r.id,
        channel: r.channel,
        sessionId: r.external_user_id,
        state: r.state,
        lastMessage: r.last_message_content || "",
        lastMessageAt: r.last_message_at,
        assignedAdmin: r.assigned_admin_name || null,
      })),
    });
  } catch (error) {
    next(error);
  }
}

// 2. Ambil seluruh riwayat pesan satu percakapan
export async function getConversationMessages(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const messages = await query(
      `SELECT id, sender_type, content, created_at
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC`,
      [id]
    );

    res.json({
      success: true,
      data: messages.map((m: any) => ({
        id: m.id,
        senderType: m.sender_type,
        content: m.content,
        createdAt: m.created_at,
      })),
    });
  } catch (error) {
    next(error);
  }
}

// 3. Admin mengambil alih percakapan (kunci bot AI)
export async function takeoverConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const adminId = req.user?.id;

    await query(
      `UPDATE conversations
       SET state = 'AGENT_ACTIVE', assigned_admin_id = $1, updated_at = NOW()
       WHERE id = $2`,
      [adminId, id]
    );

    // Kirim notifikasi sistem ke thread
    const notifyMsg = `Sesi ini sekarang ditangani langsung oleh staf admin kami (${req.user?.fullName}).`;
    await query(
      `INSERT INTO messages (conversation_id, sender_type, content)
       VALUES ($1, 'SYSTEM', $2)`,
      [id, notifyMsg]
    );

    res.json({
      success: true,
      message: "Kamu telah berhasil mengambil alih percakapan ini.",
      data: { conversationId: id, state: "AGENT_ACTIVE" },
    });
  } catch (error) {
    next(error);
  }
}

// 4. Admin mengirim pesan balasan manual ke pelanggan
/**
 * Fetch channel and latest WhatsApp reply target (`replyChatId` for @lid or phone).
 */
async function getConversationDeliveryInfo(conversationId: string): Promise<{
  id: string;
  channel: string;
  replyTarget: string;
} | null> {
  const rows = await query(
    `SELECT c.id, c.channel, c.external_user_id,
            (
              SELECT metadata->>'replyChatId'
              FROM messages
              WHERE conversation_id = c.id
                AND metadata ? 'replyChatId'
              ORDER BY created_at DESC
              LIMIT 1
            ) AS reply_chat_id
     FROM conversations c
     WHERE c.id = $1`,
    [conversationId]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    id: row.id,
    channel: row.channel,
    replyTarget: row.reply_chat_id || row.external_user_id,
  };
}

/**
 * Forward an admin or system message to WhatsApp when the conversation originated there.
 */
async function dispatchWhatsAppIfApplicable(
  conv: { channel: string; replyTarget: string },
  text: string,
  contextLabel: string
): Promise<boolean | null> {
  if (conv.channel !== "WHATSAPP") return null;
  const sendRes = await sendWhatsAppMessage(conv.replyTarget, text);
  if (!sendRes.sent) {
    console.warn(`[${contextLabel} -> WhatsApp Warning] ${sendRes.error}`);
  }
  return sendRes.sent;
}

export async function sendAdminMessage(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const validated = adminReplySchema.parse(req.body);

    const conv = await getConversationDeliveryInfo(id);
    if (!conv) {
      res.status(404).json({ success: false, message: "Percakapan tidak ditemukan." });
      return;
    }

    const inserted = await query(
      `INSERT INTO messages (conversation_id, sender_type, content)
       VALUES ($1, 'AGENT', $2)
       RETURNING id, created_at`,
      [id, validated.content]
    );

    await query(
      `UPDATE conversations
       SET last_message_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    const whatsappDelivered = await dispatchWhatsAppIfApplicable(
      conv,
      validated.content,
      "Admin Reply"
    );

    res.json({
      success: true,
      message: "Pesan balasan berhasil terkirim.",
      data: {
        id: inserted[0].id,
        content: validated.content,
        createdAt: inserted[0].created_at,
        whatsappDelivered,
      },
    });
  } catch (error) {
    next(error);
  }
}

// 5. Tandai percakapan selesai & pulihkan bot AI
export async function resolveConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const conv = await getConversationDeliveryInfo(id);
    if (!conv) {
      res.status(404).json({ success: false, message: "Percakapan tidak ditemukan." });
      return;
    }

    await query(
      `UPDATE conversations
       SET state = 'RESOLVED', updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    const closingMsg =
      "Percakapan ini telah ditandai selesai. Terima kasih telah menghubungi layanan Codeva!";
    await query(
      `INSERT INTO messages (conversation_id, sender_type, content)
       VALUES ($1, 'SYSTEM', $2)`,
      [id, closingMsg]
    );

    const whatsappDelivered = await dispatchWhatsAppIfApplicable(
      conv,
      closingMsg,
      "Admin Resolve"
    );

    res.json({
      success: true,
      message: "Percakapan telah ditandai selesai.",
      data: { conversationId: id, state: "RESOLVED", whatsappDelivered },
    });
  } catch (error) {
    next(error);
  }
}

// 6. Daftar seluruh tiket komplain
export async function listComplaints(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const rows = await query(
      `SELECT c.id, c.ticket_number, c.category, c.description, c.status,
              c.resolution_notes, c.created_at, cust.name as customer_name,
              cust.phone as customer_phone, s.service_number
       FROM complaints c
       JOIN customers cust ON c.customer_id = cust.id
       LEFT JOIN services s ON c.service_id = s.id
       ORDER BY c.created_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      data: rows.map((r: any) => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        serviceNumber: r.service_number,
        category: r.category,
        description: r.description,
        status: r.status,
        resolutionNotes: r.resolution_notes,
        createdAt: r.created_at,
      })),
    });
  } catch (error) {
    next(error);
  }
}

// 7. Perbarui status tiket komplain
export async function updateComplaintStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const { status, resolutionNotes } = req.body;

    const validStatuses = ["SUBMITTED", "IN_REVIEW", "FOLLOWED_UP", "RESOLVED", "CLOSED"];
    if (!validStatuses.includes(status)) {
      res.status(400).json({
        success: false,
        message: "Status komplain tidak valid.",
      });
      return;
    }

    await query(
      `UPDATE complaints
       SET status = $1, resolution_notes = COALESCE($2, resolution_notes), updated_at = NOW()
       WHERE id = $3`,
      [status, resolutionNotes || null, id]
    );

    res.json({
      success: true,
      message: "Status tiket komplain berhasil diperbarui.",
      data: { id, status },
    });
  } catch (error) {
    next(error);
  }
}
