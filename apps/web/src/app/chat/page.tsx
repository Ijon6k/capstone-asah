"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  Title,
  Text,
  TextInput,
  ActionIcon,
  Button,
  Badge,
  Paper,
  Tooltip,
  Loader,
  Container,
} from "@mantine/core";
import {
  Send,
  Bot,
  User,
  UserCheck,
  Calendar,
  HelpCircle,
  RotateCcw,
  ArrowUpRight,
} from "lucide-react";

interface ChatMessage {
  id: string;
  senderType: "CUSTOMER" | "AI" | "AGENT" | "SYSTEM";
  content: string;
  createdAt: string;
}

const SUGGESTED_PROMPTS = [
  "Cek ketersediaan teknisi besok",
  "Berapa estimasi biaya deep clean & thermal paste?",
  "Bagaimana cara melacak tiket servis TKT-...?",
  "Bagaimana syarat klaim garansi servis?",
];

function parseInlineMarkdown(text: string, isCustomer: boolean, keyPrefix: string) {
  const tokenRegex = /(\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      elements.push(text.substring(lastIndex, match.index));
    }

    const fullMatch = match[0];
    const linkText = match[2];
    const linkHref = match[3];
    const codeText = match[4];
    const boldText = match[5];
    const italicText = match[6];

    if (linkText && linkHref) {
      elements.push(
        <Link
          key={`${keyPrefix}-link-${match.index}`}
          href={linkHref}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 2,
            fontWeight: 600,
            color: isCustomer ? "#FFFFFF" : "var(--brand-green)",
            textDecoration: "underline",
            textUnderlineOffset: 2,
            margin: "0 2px",
          }}
        >
          <span>{linkText}</span>
          <ArrowUpRight size={12} style={{ display: "inline" }} />
        </Link>
      );
    } else if (codeText) {
      elements.push(
        <code
          key={`${keyPrefix}-code-${match.index}`}
          style={{
            fontFamily: "monospace",
            fontSize: "0.85em",
            padding: "2px 6px",
            borderRadius: 4,
            backgroundColor: isCustomer
              ? "rgba(255, 255, 255, 0.2)"
              : "var(--surface-elevated, #F3F4F6)",
            color: isCustomer ? "#FFFFFF" : "var(--text-primary)",
            border: isCustomer ? "none" : "1px solid var(--border-subtle)",
          }}
        >
          {codeText}
        </code>
      );
    } else if (boldText) {
      elements.push(
        <strong
          key={`${keyPrefix}-bold-${match.index}`}
          style={{ fontWeight: 700 }}
        >
          {boldText}
        </strong>
      );
    } else if (italicText) {
      elements.push(
        <em
          key={`${keyPrefix}-italic-${match.index}`}
          style={{ fontStyle: "italic" }}
        >
          {italicText}
        </em>
      );
    }

    lastIndex = match.index + fullMatch.length;
  }

  if (lastIndex < text.length) {
    elements.push(text.substring(lastIndex));
  }

  return elements.length > 0 ? elements : text;
}

function renderFormattedMessage(content: string, isCustomer: boolean = false) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];

  lines.forEach((line, lineIndex) => {
    const trimmed = line.trim();

    if (!trimmed) {
      blocks.push(
        <Box key={`empty-${lineIndex}`} style={{ height: 6 }} />
      );
      return;
    }

    // Header markdown: ###, ##, #
    const headerMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headerMatch) {
      const headerText = headerMatch[2];
      blocks.push(
        <Text
          key={`header-${lineIndex}`}
          fw={700}
          size="sm"
          style={{
            marginTop: 6,
            marginBottom: 2,
            color: isCustomer ? "#FFFFFF" : "var(--brand-green-dark, #065F46)",
          }}
        >
          {parseInlineMarkdown(headerText, isCustomer, `h-${lineIndex}`)}
        </Text>
      );
      return;
    }

    // Bullet list: - item, * item, • item
    const bulletMatch = trimmed.match(/^([-*•])\s+(.+)$/);
    if (bulletMatch) {
      const itemText = bulletMatch[2];
      blocks.push(
        <Box
          key={`bullet-${lineIndex}`}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 8,
            margin: "2px 0",
          }}
        >
          <Box
            style={{
              width: 5,
              height: 5,
              borderRadius: "50%",
              backgroundColor: isCustomer
                ? "#FFFFFF"
                : "var(--brand-green, #059669)",
              marginTop: 7,
              flexShrink: 0,
            }}
          />
          <Box style={{ flex: 1, lineHeight: 1.6, color: "inherit" }}>
            {parseInlineMarkdown(itemText, isCustomer, `b-${lineIndex}`)}
          </Box>
        </Box>
      );
      return;
    }

    // Numbered list: 1. item, 2. item
    const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (numMatch) {
      const num = numMatch[1];
      const itemText = numMatch[2];
      blocks.push(
        <Box
          key={`num-${lineIndex}`}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 6,
            margin: "2px 0",
          }}
        >
          <Text
            size="xs"
            fw={700}
            style={{
              color: isCustomer
                ? "#FFFFFF"
                : "var(--brand-green, #059669)",
              minWidth: 16,
              flexShrink: 0,
            }}
          >
            {num}.
          </Text>
          <Box style={{ flex: 1, lineHeight: 1.6, color: "inherit" }}>
            {parseInlineMarkdown(itemText, isCustomer, `n-${lineIndex}`)}
          </Box>
        </Box>
      );
      return;
    }

    // Regular line
    blocks.push(
      <Box
        key={`p-${lineIndex}`}
        style={{ lineHeight: 1.6, color: "inherit", margin: "1px 0" }}
      >
        {parseInlineMarkdown(trimmed, isCustomer, `p-${lineIndex}`)}
      </Box>
    );
  });

  return (
    <Box style={{ display: "flex", flexDirection: "column" }}>
      {blocks}
    </Box>
  );
}

export default function ChatPage() {
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMsg, setInputMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [convState, setConvState] = useState("AI_ACTIVE");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let sid = localStorage.getItem("codeva_chat_session");
    if (!sid) {
      sid = "ses_" + Math.random().toString(36).substring(2, 10);
      localStorage.setItem("codeva_chat_session", sid);
    }
    setSessionId(sid);
    loadMessages(sid);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Smart Polling: HANYA aktif jika terhubung / menunggu admin manusia (interval 3 detik)
  useEffect(() => {
    if (convState === "AI_ACTIVE" || !sessionId) return;

    const interval = setInterval(() => {
      loadMessages(sessionId);
    }, 3000);

    return () => clearInterval(interval);
  }, [convState, sessionId]);

  async function loadMessages(sid: string) {
    try {
      const res = await fetch(`/api/v1/chat/messages/${sid}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setConvState(data.data.state || "AI_ACTIVE");
        if (data.data.messages && data.data.messages.length > 0) {
          setMessages(data.data.messages);
        } else {
          setMessages([
            {
              id: "welcome",
              senderType: "AI",
              content:
                "Halo! Selamat datang di Codeva ServiceHub. Saya asisten virtual teknis resmi Codeva.\n\nSaya dapat membantu mengecek ketersediaan jadwal teknisi di [Booking Servis](/calendar), melacak status nota servis (sebutkan nomor nota kamu), atau menjawab pertanyaan di [Halaman FAQ](/faq).\n\nJika ingin langsung berbicara dengan tim admin manusia kami, kamu cukup ketik '0' kapan saja ya!",
              createdAt: new Date().toISOString(),
            },
          ]);
        }
      }
    } catch {
      // offline fallback
    }
  }

  async function handleResetSession() {
    if (!confirm("Mulai sesi percakapan baru? Riwayat obrolan sesi ini akan direset.")) return;
    const newSid = "ses_" + Math.random().toString(36).substring(2, 10);
    localStorage.setItem("codeva_chat_session", newSid);
    setSessionId(newSid);
    setMessages([
      {
        id: "welcome_new",
        senderType: "AI",
        content:
          "Sesi baru dimulai! Ada yang bisa kami bantu seputar servis laptop kamu hari ini? Cek jadwal teknisi di [Booking Servis](/calendar) atau ketik '0' untuk berbicara dengan staf admin.",
        createdAt: new Date().toISOString(),
      },
    ]);
    setConvState("AI_ACTIVE");
  }

  async function sendMessage(textToSend?: string) {
    const text = (textToSend || inputMsg).trim();
    if (!text || loading || !sessionId) return;

    setInputMsg("");
    setLoading(true);

    const userTempMsg: ChatMessage = {
      id: "temp_" + Date.now(),
      senderType: "CUSTOMER",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userTempMsg]);

    try {
      const res = await fetch("/api/v1/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: text,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setConvState(data.data.state);
        const botReply: ChatMessage = {
          id: "bot_" + Date.now(),
          senderType: data.data.state === "WAITING_AGENT" ? "SYSTEM" : "AI",
          content: data.data.reply,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, botReply]);
      } else {
        const warnMsg: ChatMessage = {
          id: "warn_" + Date.now(),
          senderType: "SYSTEM",
          content:
            data?.message ||
            "Permintaan tidak dapat diproses saat ini. Mohon tunggu sebentar dan coba lagi.",
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, warnMsg]);
      }
    } catch {
      const errMsg: ChatMessage = {
        id: "err_" + Date.now(),
        senderType: "SYSTEM",
        content:
          "Maaf, asisten AI sedang mengalami gangguan sambungan. Kamu tetap bisa melihat informasi layanan melalui [Halaman FAQ](/faq) atau mengecek jadwal teknisi melalui [Booking Servis](/calendar). Ketik '0' jika ingin langsung dihubungkan dengan staf admin.",
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  return (
    <Box
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 4.5rem)",
        maxWidth: 920,
        margin: "0 auto",
        width: "100%",
        padding: "0 12px",
      }}
    >
      {/* 1. Conversational Header */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mt="xs"
        style={{
          backgroundColor: "var(--surface-card)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <Group justify="space-between" align="center">
          <Group gap="sm">
            <Box
              style={{
                width: 38,
                height: 38,
                borderRadius: "50%",
                backgroundColor: "var(--brand-green-tint)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--brand-green)",
                position: "relative",
              }}
            >
              {convState === "AGENT_ACTIVE" ? (
                <UserCheck size={20} />
              ) : (
                <Bot size={20} />
              )}
              <Box
                style={{
                  position: "absolute",
                  bottom: 0,
                  right: 0,
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  backgroundColor:
                    convState === "WAITING_AGENT"
                      ? "#F59E0B"
                      : "#10B981",
                  border: "2px solid var(--surface-card)",
                }}
              />
            </Box>

            <Stack gap={1}>
              <Group gap="xs">
                <Text fw={700} size="sm" c="var(--text-primary)">
                  {convState === "AGENT_ACTIVE"
                    ? "Staf Layanan Pelanggan"
                    : "Asisten AI Codeva ServiceHub"}
                </Text>
                <Badge
                  color={
                    convState === "WAITING_AGENT"
                      ? "yellow"
                      : convState === "AGENT_ACTIVE"
                      ? "blue"
                      : "codeva"
                  }
                  variant="light"
                  size="xs"
                >
                  {convState === "WAITING_AGENT"
                    ? "Menunggu Staf"
                    : convState === "AGENT_ACTIVE"
                    ? "Staf Terhubung"
                    : "AI Aktif"}
                </Badge>
              </Group>
              <Text size="xs" c="dimmed">
                Informasi jadwal teknisi, tarif servis, dan pelacakan nota
              </Text>
            </Stack>
          </Group>

          <Group gap="xs">
            {convState === "AI_ACTIVE" && (
              <Button
                variant="default"
                size="xs"
                onClick={() => sendMessage("0")}
                title="Alihkan ke Admin Manusia"
              >
                Minta Staf (0)
              </Button>
            )}

            <Tooltip label="Mulai Obrolan Baru" withArrow>
              <ActionIcon
                variant="subtle"
                color="gray"
                size="md"
                onClick={handleResetSession}
                aria-label="Reset Percakapan"
              >
                <RotateCcw size={16} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
      </Paper>

      {/* 2. Messages Stream */}
      <Box
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px 4px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {messages.map((m) => {
          const isCustomer = m.senderType === "CUSTOMER";
          const isSystem = m.senderType === "SYSTEM";

          if (isSystem) {
            return (
              <Box
                key={m.id}
                p="xs"
                style={{
                  borderRadius: 8,
                  backgroundColor: "var(--surface-elevated)",
                  border: "1px solid var(--border-subtle)",
                  color: "var(--text-secondary)",
                  fontSize: "12px",
                  textAlign: "center",
                  maxWidth: 500,
                  margin: "0 auto",
                }}
              >
                {renderFormattedMessage(m.content)}
              </Box>
            );
          }

          const hasCalendarLink = m.content.includes("/calendar");
          const hasFaqLink = m.content.includes("/faq");

          return (
            <Box
              key={m.id}
              style={{
                display: "flex",
                gap: 10,
                maxWidth: "85%",
                alignSelf: isCustomer ? "flex-end" : "flex-start",
                flexDirection: isCustomer ? "row-reverse" : "row",
              }}
            >
              <Box
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  marginTop: 4,
                  backgroundColor: isCustomer
                    ? "var(--surface-elevated)"
                    : "var(--brand-green-tint)",
                  color: isCustomer
                    ? "var(--text-secondary)"
                    : "var(--brand-green)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {isCustomer ? <User size={16} /> : <Bot size={16} />}
              </Box>

              <Stack gap={6} style={{ maxWidth: "100%" }}>
                <Paper
                  p="sm"
                  radius="md"
                  withBorder={!isCustomer}
                  style={{
                    backgroundColor: isCustomer
                      ? "var(--brand-green, #059669)"
                      : "var(--surface-card)",
                    color: isCustomer ? "#FFFFFF" : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                    fontSize: "13px",
                    lineHeight: 1.6,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {renderFormattedMessage(m.content, isCustomer)}
                </Paper>

                {/* Quick Action Navigation Chips */}
                {!isCustomer && (hasCalendarLink || hasFaqLink) && (
                  <Group gap="xs">
                    {hasCalendarLink && (
                      <Button
                        component={Link}
                        href="/calendar"
                        variant="light"
                        color="codeva"
                        size="compact-xs"
                        leftSection={<Calendar size={12} />}
                      >
                        Buka Booking Servis
                      </Button>
                    )}
                    {hasFaqLink && (
                      <Button
                        component={Link}
                        href="/faq"
                        variant="default"
                        size="compact-xs"
                        leftSection={<HelpCircle size={12} />}
                      >
                        Lihat FAQ
                      </Button>
                    )}
                  </Group>
                )}
              </Stack>
            </Box>
          );
        })}

        {/* Loading Indicator */}
        {loading && (
          <Box style={{ display: "flex", gap: 10, alignSelf: "flex-start" }}>
            <Box
              style={{
                width: 30,
                height: 30,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "var(--brand-green-tint)",
                color: "var(--brand-green)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <Bot size={16} />
            </Box>
            <Paper
              p="sm"
              radius="md"
              withBorder
              style={{
                backgroundColor: "var(--surface-card)",
                borderColor: "var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Loader size="xs" color="codeva" />
              <Text size="xs" c="dimmed">
                Sedang mengetik...
              </Text>
            </Paper>
          </Box>
        )}

        <div ref={messagesEndRef} />
      </Box>

      {/* 3. Suggested Questions Pills */}
      {messages.length <= 2 && (
        <Box pb="xs">
          <Text size="xs" c="dimmed" mb={6} fw={600}>
            Contoh Pertanyaan Populer:
          </Text>
          <Group gap={6}>
            {SUGGESTED_PROMPTS.map((prompt) => (
              <Button
                key={prompt}
                variant="default"
                size="compact-xs"
                radius="xl"
                disabled={loading}
                onClick={() => sendMessage(prompt)}
                style={{ fontWeight: 400 }}
              >
                {prompt}
              </Button>
            ))}
          </Group>
        </Box>
      )}

      {/* 4. Sticky Bottom Message Composer */}
      <Paper
        withBorder
        p="sm"
        radius="md"
        mb="md"
        style={{
          backgroundColor: "var(--surface-card)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <Group gap="xs" align="center">
            <TextInput
              ref={inputRef}
              placeholder={
                convState === "WAITING_AGENT"
                  ? "Kirim pesan ke antrean staf admin..."
                  : "Tanyakan jadwal teknisi, biaya, atau ketik '0' untuk staf..."
              }
              value={inputMsg}
              onChange={(e) => setInputMsg(e.target.value)}
              disabled={loading}
              style={{ flex: 1 }}
              size="sm"
              radius="md"
              styles={{
                input: {
                  backgroundColor: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                },
              }}
            />

            <ActionIcon
              type="submit"
              color="codeva"
              size="lg"
              radius="md"
              disabled={loading || !inputMsg.trim()}
              aria-label="Kirim Pesan"
            >
              <Send size={16} />
            </ActionIcon>
          </Group>
        </form>

        <Group justify="space-between" mt={6} style={{ fontSize: "11px", color: "var(--text-muted)" }}>
          <Text size="xs" c="dimmed">
            Jawaban didasarkan pada SOP resmi & database Codeva ServiceHub.
          </Text>
          <Link
            href="/calendar"
            style={{ color: "var(--brand-green)", textDecoration: "none", fontSize: "12px" }}
          >
            Booking Jadwal Langsung →
          </Link>
        </Group>
      </Paper>
    </Box>
  );
}
