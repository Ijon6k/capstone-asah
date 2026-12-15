"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Container,
  Group,
  Button,
  Burger,
  Drawer,
  Stack,
  Text,
  Badge,
} from "@mantine/core";
import { Calendar, Search, MessageSquare } from "lucide-react";
import { CodevaLogo, ThemeToggle } from "./ui";

export function SiteHeader() {
  const pathname = usePathname();
  const [opened, setOpened] = useState(false);

  const navLinks = [
    { label: "Beranda", href: "/" },
    { label: "Layanan", href: "/#layanan" },
    { label: "FAQ", href: "/faq" },
    { label: "Klaim Garansi", href: "/complaints" },
  ];

  const isActive = (href: string) => {
    if (href === "/#layanan") return false;
    return pathname === href;
  };

  const outletAddress = process.env.NEXT_PUBLIC_OUTLET_ADDRESS;
  const outletPhone = process.env.NEXT_PUBLIC_OUTLET_PHONE;

  return (
    <Box component="header" style={{ position: "sticky", top: 0, zIndex: 100 }}>
      {/* Top Operational Status Bar */}
      <Box
        style={{
          backgroundColor: "var(--bg-subtle)",
          borderBottom: "1px solid var(--border-subtle)",
          fontSize: "12px",
          color: "var(--text-secondary)",
          transition: "background-color 150ms ease, border-color 150ms ease",
        }}
        py={6}
      >
        <Container size="lg">
          <Group justify="space-between" gap="xs">
            <Group gap="sm" style={{ fontSize: "12px" }}>
              <Text span fw={600} size="xs" c="var(--text-primary)">
                Codeva Service Center
              </Text>
              {outletAddress && (
                <Text span c="dimmed" size="xs" visibleFrom="sm">
                  • {outletAddress}
                </Text>
              )}
              <Badge color="codeva" variant="light" size="xs" radius="sm" visibleFrom="xs">
                Buka: Sen–Sab 10.00 - 22.00 WIB
              </Badge>
            </Group>
            {outletPhone && (
              <Text span size="xs" c="dimmed" visibleFrom="md">
                Kontak: {outletPhone}
              </Text>
            )}
          </Group>
        </Container>
      </Box>

      <div className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <Container size="lg">
          <div className="flex min-h-[64px] items-center justify-between gap-2 lg:min-h-[70px]">
            <div className="hidden sm:block">
              <CodevaLogo size="md" />
            </div>
            <div className="sm:hidden">
              <CodevaLogo size="sm" withSubtitle={false} />
            </div>

            <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive(link.href) ? "page" : undefined}
                  className="whitespace-nowrap rounded-md px-2 py-2 text-[13px] font-medium text-[color:var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[color:var(--text-primary)] aria-[current=page]:bg-[var(--brand-green-tint)] aria-[current=page]:font-semibold aria-[current=page]:text-[color:var(--brand-green-hover)] xl:px-3"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden sm:block">
                <ThemeToggle size="md" />
              </div>
              <div className="hidden lg:block">
                <Button
                  component={Link}
                  href="/tracking"
                  variant={pathname === "/tracking" ? "light" : "outline"}
                  color="codeva"
                  size="sm"
                  px="sm"
                  leftSection={<Search size={15} />}
                >
                  Lacak Servis
                </Button>
              </div>
              <Button
                component={Link}
                href="/calendar"
                color="codeva"
                size="sm"
                px="sm"
                aria-label="Booking Servis"
              >
                <Calendar size={15} className="hidden sm:mr-2 sm:block" />
                <span className="hidden min-[360px]:inline">
                  Booking<span className="hidden sm:inline"> Servis</span>
                </span>
                <Calendar size={16} className="min-[360px]:hidden" />
              </Button>
              <div className="lg:hidden">
                <Burger
                  opened={opened}
                  onClick={() => setOpened(true)}
                  aria-label="Buka menu"
                  aria-expanded={opened}
                  size="sm"
                />
              </div>
            </div>
          </div>
        </Container>
      </div>

      {pathname !== "/chat" && !pathname.startsWith("/admin") && (
        <Link
          href="/chat"
          aria-label="Tanya AI"
          className="fixed right-4 flex h-12 items-center gap-2 rounded-full bg-emerald-700 px-4 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-emerald-800 sm:right-6"
          style={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
        >
          <MessageSquare size={18} />
          <span className="hidden sm:inline">Tanya AI</span>
        </Link>
      )}

      {/* Mobile Drawer */}
      <Drawer
        opened={opened}
        onClose={() => setOpened(false)}
        title={<CodevaLogo size="sm" withSubtitle={false} />}
        closeButtonProps={{ "aria-label": "Tutup menu" }}
        padding="md"
        size="xs"
        styles={{
          content: {
            backgroundColor: "var(--surface-card)",
          },
          header: {
            backgroundColor: "var(--surface-card)",
            borderBottom: "1px solid var(--border-subtle)",
          },
        }}
      >
        <Stack gap="xs" mt="sm">
          {navLinks.map((link) => (
            <Button
              key={link.href}
              component={Link}
              href={link.href}
              variant={isActive(link.href) ? "light" : "subtle"}
              color="codeva"
              justify="flex-start"
              onClick={() => setOpened(false)}
            >
              {link.label}
            </Button>
          ))}
          <div className="flex items-center justify-between px-4 sm:hidden">
            <Text size="sm">Tema</Text>
            <ThemeToggle size="md" />
          </div>

          <Box mt="md" pt="md" style={{ borderTop: "1px solid var(--border-subtle)" }}>
            <Stack gap="xs">
              <Button
                component={Link}
                href="/calendar"
                variant="filled"
                color="codeva"
                fullWidth
                leftSection={<Calendar size={16} />}
                onClick={() => setOpened(false)}
              >
                Booking Servis
              </Button>
              <Button
                component={Link}
                href="/tracking"
                variant="default"
                fullWidth
                leftSection={<Search size={16} />}
                onClick={() => setOpened(false)}
              >
                Lacak Servis
              </Button>
            </Stack>
          </Box>
        </Stack>
      </Drawer>
    </Box>
  );
}
