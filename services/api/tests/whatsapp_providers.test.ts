import crypto from "crypto";
import { afterEach, describe, expect, it } from "bun:test";
import {
  getWhatsAppConfig,
  normalizeIndonesianPhone,
} from "../src/config/whatsapp.ts";
import {
  parseMetaWebhook,
  verifyMetaSignature,
  verifyMetaWebhookChallenge,
} from "../src/integrations/whatsapp/metaProvider.ts";
import {
  parseWahaWebhook,
  toWahaChatId,
  verifyWahaWebhookAuth,
} from "../src/integrations/whatsapp/wahaProvider.ts";
import {
  parseFonnteWebhook,
  verifyFonnteWebhookAuth,
} from "../src/integrations/whatsapp/fonnteProvider.ts";
import { parseWhatsAppCommand } from "../src/controllers/whatsappWebhookController.ts";

const ENV_SNAPSHOT = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in ENV_SNAPSHOT)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, ENV_SNAPSHOT);
});

describe("WhatsApp Phone & Target Helpers", () => {
  it("menormalkan berbagai format nomor Indonesia ke digit MSISDN", () => {
    expect(normalizeIndonesianPhone("0812-3456-7890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("+62 812 3456 7890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("81234567890")).toBe("6281234567890");
    expect(normalizeIndonesianPhone("6281234567890@c.us")).toBe("6281234567890");
  });

  it("memformat chatId WAHA tanpa merusak JID @lid/@c.us yang ada", () => {
    expect(toWahaChatId("08123456789")).toBe("628123456789@c.us");
    expect(toWahaChatId("628123456789@c.us")).toBe("628123456789@c.us");
    expect(toWahaChatId("123456789@lid")).toBe("123456789@lid");
    expect(toWahaChatId("")).toBe("");
  });

  it("membaca WHATSAPP_PROVIDER dari env dengan fallback aman", () => {
    process.env.WHATSAPP_PROVIDER = "WAHA";
    expect(getWhatsAppConfig().provider).toBe("waha");

    process.env.WHATSAPP_PROVIDER = "unknown-mode";
    expect(getWhatsAppConfig().provider).toBe("disabled");
  });
});

describe("Meta Cloud API Provider", () => {
  it("memvalidasi handshake GET challenge Meta", () => {
    process.env.WHATSAPP_VERIFY_TOKEN = "meta_verify_secret";

    expect(
      verifyMetaWebhookChallenge({
        "hub.mode": "subscribe",
        "hub.verify_token": "meta_verify_secret",
        "hub.challenge": "11223344",
      })
    ).toEqual({ ok: true, challenge: "11223344" });

    expect(
      verifyMetaWebhookChallenge({
        "hub.mode": "subscribe",
        "hub.verify_token": "wrong_token",
        "hub.challenge": "11223344",
      })
    ).toEqual({ ok: false });
  });

  it("memverifikasi signature X-Hub-Signature-256 pada rawBody", () => {
    process.env.WHATSAPP_APP_SECRET = "super_app_secret";
    const rawBody = Buffer.from('{"object":"whatsapp_business_account"}', "utf8");
    const sig =
      "sha256=" +
      crypto.createHmac("sha256", "super_app_secret").update(rawBody).digest("hex");

    expect(verifyMetaSignature(rawBody, sig)).toBe(true);
    expect(verifyMetaSignature(Buffer.from('{"tampered":true}'), sig)).toBe(false);
    expect(verifyMetaSignature(rawBody, undefined)).toBe(false);
  });

  it("mem-parsing pesan teks dan interactive button reply Meta", () => {
    const messages = parseMetaWebhook({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                contacts: [{ profile: { name: "Budi" } }],
                messages: [
                  {
                    id: "wamid.1",
                    from: "6281234567890",
                    type: "text",
                    text: { body: "Cek jadwal besok" },
                  },
                  {
                    id: "wamid.2",
                    from: "6281234567890",
                    type: "interactive",
                    interactive: { button_reply: { title: "Hubungi Admin" } },
                  },
                  {
                    id: "wamid.3",
                    from: "6281234567890",
                    type: "image",
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(messages).toHaveLength(3);
    expect(messages[0]).toMatchObject({
      provider: "meta",
      externalMessageId: "wamid.1",
      phoneDigits: "6281234567890",
      senderName: "Budi",
      text: "Cek jadwal besok",
      hasMedia: false,
    });
    expect(messages[1].text).toBe("Hubungi Admin");
    expect(messages[2].hasMedia).toBe(true);
  });
});

describe("WAHA Gateway Provider", () => {
  it("memverifikasi X-Webhook-Hmac sha512/sha256 dan fallback X-Webhook-Secret", () => {
    const rawBody = Buffer.from('{"event":"message","payload":{"id":"msg-1"}}', "utf8");
    process.env.WAHA_WEBHOOK_HMAC_KEY = "waha_hmac_key";

    const sig512 = crypto.createHmac("sha512", "waha_hmac_key").update(rawBody).digest("hex");
    expect(
      verifyWahaWebhookAuth(rawBody, {
        "x-webhook-hmac": sig512,
        "x-webhook-hmac-algorithm": "sha512",
      })
    ).toBe(true);

    const sig256 = crypto.createHmac("sha256", "waha_hmac_key").update(rawBody).digest("hex");
    expect(
      verifyWahaWebhookAuth(rawBody, {
        "x-webhook-hmac": sig256,
        "x-webhook-hmac-algorithm": "sha256",
      })
    ).toBe(true);

    expect(verifyWahaWebhookAuth(rawBody, { "x-webhook-hmac": "deadbeef" })).toBe(false);

    delete process.env.WAHA_WEBHOOK_HMAC_KEY;
    process.env.WAHA_WEBHOOK_SECRET = "fallback_secret";
    expect(verifyWahaWebhookAuth(rawBody, { "x-webhook-secret": "fallback_secret" })).toBe(true);
    expect(verifyWahaWebhookAuth(rawBody, { "x-webhook-secret": "wrong" })).toBe(false);
  });

  it("mem-parsing pesan pribadi WAHA dan mengabaikan grup/fromMe", () => {
    const parsed = parseWahaWebhook({
      event: "message",
      payload: {
        id: "true_62811223344@c.us_ABC",
        from: "62811223344@c.us",
        fromMe: false,
        body: "Halo Codeva",
        _data: { notifyName: "Sari" },
      },
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      provider: "waha",
      senderId: "62811223344",
      phoneDigits: "62811223344",
      replyChatId: "62811223344@c.us",
      senderName: "Sari",
      text: "Halo Codeva",
    });

    // Multi-device @lid with SenderAlt
    const lidParsed = parseWahaWebhook({
      event: "message",
      payload: {
        id: "msg-lid-1",
        from: "9988776655@lid",
        fromMe: false,
        body: "Cek tiket",
        _data: { Info: { SenderAlt: "6285566778899@s.whatsapp.net" } },
      },
    });
    expect(lidParsed[0]).toMatchObject({
      phoneDigits: "6285566778899",
      replyChatId: "6285566778899@c.us",
    });

    // Ignore fromMe, group (@g.us / participant / IsGroup), newsletter (@newsletter), broadcast/status
    expect(
      parseWahaWebhook({
        event: "message",
        payload: { id: "1", from: "6281@c.us", fromMe: true, body: "echo" },
      })
    ).toHaveLength(0);
    expect(
      parseWahaWebhook({
        event: "message",
        payload: { id: "2", from: "12345@g.us", fromMe: false, body: "grup" },
      })
    ).toHaveLength(0);
    expect(
      parseWahaWebhook({
        event: "message",
        payload: {
          id: "2b",
          from: "628111222@c.us",
          chatId: "120363000@g.us",
          participant: "628111222@c.us",
          fromMe: false,
          body: "halo di grup",
        },
      })
    ).toHaveLength(0);
    expect(
      parseWahaWebhook({
        event: "message",
        payload: {
          id: "2c",
          from: "628111222@lid",
          fromMe: false,
          body: "grup noweb",
          _data: { Info: { IsGroup: true, Chat: "120363999@g.us" } },
        },
      })
    ).toHaveLength(0);
    expect(
      parseWahaWebhook({
        event: "message",
        payload: { id: "3", from: "status@broadcast", fromMe: false, body: "story" },
      })
    ).toHaveLength(0);
    expect(
      parseWahaWebhook({
        event: "message",
        payload: { id: "4", from: "120363000@newsletter", fromMe: false, body: "saluran" },
      })
    ).toHaveLength(0);
  });
});

describe("Fonnte Gateway Provider", () => {
  it("memverifikasi secret header/query dan parsing webhook Fonnte", () => {
    process.env.FONNTE_WEBHOOK_SECRET = "fonnte_secret_123";
    expect(verifyFonnteWebhookAuth({ "x-webhook-secret": "fonnte_secret_123" }, {})).toBe(true);
    expect(verifyFonnteWebhookAuth({}, { token: "fonnte_secret_123" })).toBe(true);
    expect(verifyFonnteWebhookAuth({}, { token: "nope" })).toBe(false);

    const parsed = parseFonnteWebhook({
      inboxid: "fnt-99",
      sender: "081987654321",
      name: "Andi",
      message: "Laptop tidak menyala",
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      provider: "fonnte",
      externalMessageId: "fnt-99",
      phoneDigits: "6281987654321",
      senderName: "Andi",
      text: "Laptop tidak menyala",
    });

    // Ignore group messages (member present or @g.us)
    expect(
      parseFonnteWebhook({
        sender: "120363000@g.us",
        member: "628111222333",
        message: "Pesan grup",
      })
    ).toHaveLength(0);
  });
});

describe("WhatsApp Quick Commands (/reset, /help, handoff)", () => {
  it("mengenali /reset dan batal hanya saat dibutuhkan tanpa salah tangkap chat normal", () => {
    expect(parseWhatsAppCommand("/reset", "WAITING_AGENT")).toBe("RESET");
    expect(parseWhatsAppCommand("!reset", "AGENT_ACTIVE")).toBe("RESET");
    expect(parseWhatsAppCommand("reset", "AI_ACTIVE")).toBe("RESET");
    expect(parseWhatsAppCommand("batal", "WAITING_AGENT")).toBe("RESET");
    expect(parseWhatsAppCommand("batal", "AI_ACTIVE")).toBeNull();
  });

  it("mengenali variasi help/? dan membedakan sapaan dari handoff admin", () => {
    expect(parseWhatsAppCommand("/help", "AI_ACTIVE")).toBe("HELP");
    expect(parseWhatsAppCommand("?", "WAITING_AGENT")).toBe("HELP");
    expect(parseWhatsAppCommand("menu", "AI_ACTIVE")).toBe("HELP");

    expect(parseWhatsAppCommand("0", "AI_ACTIVE")).toBe("HANDOFF");
    expect(parseWhatsAppCommand("admin", "AI_ACTIVE")).toBe("HANDOFF");
    expect(parseWhatsAppCommand("tolong sambungkan ke admin", "AI_ACTIVE")).toBe("HANDOFF");

    expect(parseWhatsAppCommand("halo", "AI_ACTIVE")).toBeNull();
    expect(parseWhatsAppCommand("laporan orang tua rusak", "AI_ACTIVE")).toBeNull();
    expect(parseWhatsAppCommand("butuh bantuan cek jadwal", "AI_ACTIVE")).toBeNull();
  });
});


