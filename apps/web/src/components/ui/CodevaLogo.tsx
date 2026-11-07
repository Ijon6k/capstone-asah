"use client";

import React from "react";
import Link from "next/link";
import { Group, Box, Text } from "@mantine/core";

export interface CodevaLogoProps {
  size?: "sm" | "md" | "lg";
  withSubtitle?: boolean;
}

export function CodevaLogo({ size = "md", withSubtitle = true }: CodevaLogoProps) {
  const boxSize = size === "sm" ? 30 : size === "lg" ? 44 : 36;
  const textSize = size === "sm" ? "xs" : size === "lg" ? "md" : "sm";
  const iconFontSize = size === "sm" ? 14 : size === "lg" ? 20 : 16;

  return (
    <Link href="/" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 10 }}>
      <Box
        style={{
          width: boxSize,
          height: boxSize,
          borderRadius: 8,
          backgroundColor: "var(--brand-green, #059669)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#FFFFFF",
          fontWeight: 800,
          fontSize: iconFontSize,
          boxShadow: "0 1px 3px rgba(5, 150, 105, 0.2)",
          flexShrink: 0,
        }}
      >
        C
      </Box>
      <Box>
        <Text fw={800} size={textSize} lh={1.1} c="var(--text-primary)">
          Codeva ServiceHub
        </Text>
        {withSubtitle && (
          <Text size="xs" c="dimmed" lh={1.1} mt={3}>
            Pusat Servis Laptop & Komputer
          </Text>
        )}
      </Box>
    </Link>
  );
}
