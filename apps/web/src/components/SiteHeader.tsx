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
    { label: "Booking Servis", href: "/calendar" },
    { label: "Lacak Servis", href: "/tracking" },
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
            <Group gap="md">
              {outletPhone && (
                <Text span size="xs" c="dimmed" visibleFrom="md">
                  Kontak: {outletPhone}
                </Text>
              )}
              <Link
                href="/admin/login"
                style={{
                  fontSize: "12px",
                  color: "var(--brand-green)",
                  textDecoration: "none",
                  fontWeight: 600,
                }}
              >
                Portal Staf
              </Link>
            </Group>
          </Group>
        </Container>
      </Box>

      {/* Main Navbar */}
      <Box
        style={{
          backgroundColor: "var(--surface-card)",
          borderBottom: "1px solid var(--border-subtle)",
          transition: "background-color 150ms ease, border-color 150ms ease",
        }}
        py={12}
      >
        <Container size="lg">
          <Group justify="space-between">
            {/* Brand Logo */}
            <CodevaLogo size="md" />

            {/* Desktop Navigation Links */}
            <Group gap={4} visibleFrom="md">
              {navLinks.map((link) => {
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    style={{
                      textDecoration: "none",
                      padding: "6px 12px",
                      borderRadius: 6,
                      fontSize: 13,
                      fontWeight: active ? 600 : 500,
                      color: active ? "var(--brand-green)" : "var(--text-secondary)",
                      backgroundColor: active ? "var(--brand-green-tint)" : "transparent",
                      transition: "all 120ms ease",
                    }}
                  >
                    {link.label}
                  </Link>
                );
              })}
              <Link
                href="/chat"
                style={{
                  textDecoration: "none",
                  padding: "6px 12px",
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: pathname === "/chat" ? 600 : 500,
                  color: pathname === "/chat" ? "var(--brand-green)" : "var(--text-secondary)",
                  backgroundColor: pathname === "/chat" ? "var(--brand-green-tint)" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  transition: "all 120ms ease",
                }}
              >
                <MessageSquare size={14} />
                <span>Tanya AI</span>
              </Link>
            </Group>

            {/* Desktop Actions + Theme Toggle */}
            <Group gap="xs">
              <ThemeToggle size="md" />

              <Group gap="xs" visibleFrom="sm">
                <Button
                  component={Link}
                  href="/tracking"
                  variant="subtle"
                  color="gray"
                  size="xs"
                  leftSection={<Search size={14} />}
                >
                  Lacak Servis
                </Button>
                <Button
                  component={Link}
                  href="/calendar"
                  variant="filled"
                  color="codeva"
                  size="xs"
                  leftSection={<Calendar size={14} />}
                >
                  Booking Servis
                </Button>
              </Group>

              {/* Mobile Hamburger */}
              <Burger opened={opened} onClick={() => setOpened((o) => !o)} hiddenFrom="md" size="sm" />
            </Group>
          </Group>
        </Container>
      </Box>

      {/* Mobile Drawer */}
      <Drawer
        opened={opened}
        onClose={() => setOpened(false)}
        title={<CodevaLogo size="sm" withSubtitle={false} />}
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
          <Button
            component={Link}
            href="/chat"
            variant={pathname === "/chat" ? "light" : "subtle"}
            color="codeva"
            justify="flex-start"
            leftSection={<MessageSquare size={16} />}
            onClick={() => setOpened(false)}
          >
            Tanya AI
          </Button>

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
                Lacak Nota Servis
              </Button>
            </Stack>
          </Box>
        </Stack>
      </Drawer>
    </Box>
  );
}
