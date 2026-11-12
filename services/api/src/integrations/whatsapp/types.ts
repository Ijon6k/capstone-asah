import type { WhatsAppProviderName } from "../../config/whatsapp.ts";

export interface NormalizedInboundMessage {
  provider: Exclude<WhatsAppProviderName, "disabled">;
  externalMessageId: string;
  /** ID percakapan kanonik yang disimpan di conversations.external_user_id (mis. 628123...) */
  senderId: string;
  /** Nomor MSISDN pelanggan jika tersedia (untuk dicocokkan ke tabel customers) */
  phoneDigits: string;
  /** Target chat ID / nomor tujuan saat membalas via provider terkait */
  replyChatId: string;
  senderName?: string;
  text: string;
  hasMedia: boolean;
}

export interface WhatsAppSendResult {
  sent: boolean;
  provider: WhatsAppProviderName;
  externalMessageId?: string;
  error?: string;
}

