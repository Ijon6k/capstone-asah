"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Container, SimpleGrid, Stack, Text, Group, Title } from "@mantine/core";
import { ShieldCheck, Clock, MapPin, Phone } from "lucide-react";
import { CodevaLogo } from "./ui";

export function SiteFooter() {
  const pathname = usePathname();

  // Chatbot uses full-height layout without footer
  if (pathname === "/chat") {
    return null;
  }

  return (
    <Box
      component="footer"
      style={{
        backgroundColor: "var(--surface-card)",
        borderTop: "1px solid var(--border-subtle)",
        marginTop: "auto",
        transition: "background-color 150ms ease, border-color 150ms ease",
      }}
      py={{ base: "xl", sm: 48 }}
    >
      <Container size="lg">
        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing={{ base: "xl", md: 32 }}>
          {/* Brand & Purpose */}
          <Stack gap="xs" style={{ gridColumn: "span 1" }}>
            <CodevaLogo size="sm" withSubtitle={false} />
            <Text size="xs" c="dimmed" lh={1.6}>
              Pusat servis laptop dan komputer dengan proses transparan, suku cadang bergaransi, dan diagnosa awal di meja teknisi.
            </Text>
            <Group gap={6} mt={4}>
              <ShieldCheck size={16} style={{ color: "var(--brand-green)" }} />
              <Text size="xs" fw={600} c="var(--text-primary)">
                Garansi 30 Hari Jasa & 90 Hari Komponen
              </Text>
            </Group>
          </Stack>

          {/* Customer Navigation */}
          <Stack gap="xs">
            <Title order={5} size="xs" fw={700} tt="uppercase" c="var(--text-muted)" style={{ letterSpacing: "0.06em" }}>
              Layanan Pelanggan
            </Title>
            <Stack gap={6} style={{ fontSize: 13 }}>
              <Link href="/calendar" style={{ textDecoration: "none", color: "var(--text-secondary)" }}>
                Jadwal & Booking Servis
              </Link>
              <Link href="/tracking" style={{ textDecoration: "none", color: "var(--text-secondary)" }}>
                Lacak Status Nota Servis
              </Link>
              <Link href="/faq" style={{ textDecoration: "none", color: "var(--text-secondary)" }}>
                Pusat Bantuan & Tarif
              </Link>
              <Link href="/complaints" style={{ textDecoration: "none", color: "var(--text-secondary)" }}>
                Pengajuan Klaim Garansi
              </Link>
              <Link href="/chat" style={{ textDecoration: "none", color: "var(--brand-green)", fontWeight: 500 }}>
                Konsultasi Kerusakan (AI)
              </Link>
            </Stack>
          </Stack>

          {/* Operating Hours */}
          <Stack gap="xs">
            <Title order={5} size="xs" fw={700} tt="uppercase" c="var(--text-muted)" style={{ letterSpacing: "0.06em" }}>
              Jam Operasional
            </Title>
            <Stack gap={6} style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              <Group gap={6} align="flex-start">
                <Clock size={14} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                <Box>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    Senin — Sabtu
                  </Text>
                  <Text size="xs" c="dimmed">
                    10.00 — 22.00 WIB
                  </Text>
                </Box>
              </Group>
              <Group gap={6} align="flex-start" mt={4}>
                <Clock size={14} style={{ color: "var(--text-muted)", marginTop: 2, flexShrink: 0 }} />
                <Box>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    Minggu & Libur Nasional
                  </Text>
                  <Text size="xs" c="dimmed">
                    Tutup / Libur
                  </Text>
                </Box>
              </Group>
            </Stack>
          </Stack>

          {/* Location & Contact */}
          <Stack gap="xs">
            <Title order={5} size="xs" fw={700} tt="uppercase" c="var(--text-muted)" style={{ letterSpacing: "0.06em" }}>
              Outlet & Bantuan
            </Title>
            <Stack gap={6} style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              <Group gap={6} align="flex-start">
                <MapPin size={14} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                <Text size="xs" lh={1.5} c="var(--text-secondary)">
                  {process.env.NEXT_PUBLIC_OUTLET_ADDRESS || "Outlet Codeva ServiceHub"}
                </Text>
              </Group>
              <Group gap={6} mt={4}>
                <Phone size={14} style={{ color: "var(--brand-green)", flexShrink: 0 }} />
                <Text size="xs" c="var(--text-secondary)">
                  {process.env.NEXT_PUBLIC_OUTLET_PHONE || "Konsultasi via Live Chat / WhatsApp"}
                </Text>
              </Group>
            </Stack>
          </Stack>
        </SimpleGrid>

        <Box
          mt="xl"
          pt="lg"
          style={{
            borderTop: "1px solid var(--border-subtle)",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            fontSize: "12px",
            color: "var(--text-muted)",
          }}
        >
          <Text size="xs" c="dimmed">
            &copy; {new Date().getFullYear()} Codeva ServiceHub. Seluruh hak cipta dilindungi.
          </Text>
          <Group gap="md">
            <Text size="xs" c="dimmed">
              Transparansi Biaya & Kualitas Servis Terjamin
            </Text>
            <Link href="/admin/login" style={{ color: "var(--text-muted)", textDecoration: "none" }}>
              Staf Internal
            </Link>
          </Group>
        </Box>
      </Container>
    </Box>
  );
}
