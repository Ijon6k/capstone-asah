"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  Title,
  Text,
  TextInput,
  PasswordInput,
  Button,
  Alert,
  Paper,
} from "@mantine/core";
import { AlertCircle, ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { PageContainer, AppCard, CodevaLogo } from "@/components/ui";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(
          data.message ||
            "Kredensial tidak cocok. Silakan periksa kembali username dan kata sandi kamu."
        );
      } else {
        router.push("/admin/inbox");
      }
    } catch {
      setErrorMsg(
        "Koneksi ke server otentikasi gagal. Pastikan layanan backend aktif."
      );
    } finally {
      setLoading(false);
    }
  }

  function fillDemo() {
    setUsername("admin");
    setPassword("AdminPass123!");
  }

  return (
    <Box
      py={{ base: 48, sm: 80 }}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "calc(100vh - 12rem)",
      }}
    >
      <Box style={{ width: "100%", maxWidth: 440, padding: "0 16px" }}>
        <Stack gap="md">
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "13px",
              color: "var(--text-secondary)",
              textDecoration: "none",
            }}
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Beranda Publik</span>
          </Link>

          <AppCard p="xl">
            <Stack gap="lg">
              <Stack gap="xs">
                <CodevaLogo size="sm" withSubtitle={false} />
                <Title order={1} size="h3" fw={800} c="var(--text-primary)" mt="xs">
                  Konsol Staf Layanan & Teknisi
                </Title>
                <Text size="xs" c="dimmed" lh={1.5}>
                  Akses internal untuk penanganan percakapan pelanggan, antrean servis, dan manajemen operasional.
                </Text>
              </Stack>

              {errorMsg && (
                <Alert
                  color="red"
                  variant="light"
                  icon={<AlertCircle size={16} />}
                  title="Gagal Masuk"
                >
                  {errorMsg}
                </Alert>
              )}

              <form onSubmit={handleLogin}>
                <Stack gap="md">
                  <TextInput
                    label="Username Staf"
                    placeholder="Masukkan username akun staf"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    styles={{
                      input: { fontFamily: "monospace" },
                    }}
                  />

                  <PasswordInput
                    label="Kata Sandi"
                    placeholder="••••••••••••"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />

                  <Button
                    type="submit"
                    color="codeva"
                    size="md"
                    fullWidth
                    loading={loading}
                    rightSection={<ArrowRight size={16} />}
                    mt="xs"
                  >
                    Masuk ke Konsol
                  </Button>
                </Stack>
              </form>

              <Group
                justify="space-between"
                align="center"
                pt="sm"
                style={{
                  borderTop: "1px solid var(--border-subtle)",
                  fontSize: "12px",
                }}
              >
                <Text size="xs" c="dimmed">
                  Akun pengujian lokal:
                </Text>
                <Button
                  variant="subtle"
                  color="codeva"
                  size="compact-xs"
                  onClick={fillDemo}
                  style={{ fontFamily: "monospace" }}
                >
                  admin / AdminPass123!
                </Button>
              </Group>
            </Stack>
          </AppCard>
        </Stack>
      </Box>
    </Box>
  );
}
