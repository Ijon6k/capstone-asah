import { getWhatsAppConfig, type WhatsAppProviderName } from "../../config/whatsapp.ts";
import { sendFonnteTextMessage } from "./fonnteProvider.ts";
import { sendMetaTextMessage } from "./metaProvider.ts";
import type { WhatsAppSendResult } from "./types.ts";
import { sendWahaTextMessage } from "./wahaProvider.ts";

export function getActiveWhatsAppProvider(): WhatsAppProviderName {
  return getWhatsAppConfig().provider;
}

/**
 * Mengirim balasan teks WhatsApp melalui provider aktif pada .env (WHATSAPP_PROVIDER).
 */
export async function sendWhatsAppMessage(
  toChatIdOrPhone: string,
  text: string,
  overrideProvider?: WhatsAppProviderName
): Promise<WhatsAppSendResult> {
  const provider = overrideProvider && overrideProvider !== "disabled"
    ? overrideProvider
    : getActiveWhatsAppProvider();

  if (provider === "disabled") {
    return {
      sent: false,
      provider: "disabled",
      error: "WHATSAPP_PROVIDER sedang diset 'disabled'.",
    };
  }

  switch (provider) {
    case "meta":
      return sendMetaTextMessage(toChatIdOrPhone, text);
    case "waha":
      return sendWahaTextMessage(toChatIdOrPhone, text);
    case "fonnte":
      return sendFonnteTextMessage(toChatIdOrPhone, text);
    default:
      return {
        sent: false,
        provider: "disabled",
        error: `Provider WhatsApp tidak dikenal: ${provider}`,
      };
  }
}

