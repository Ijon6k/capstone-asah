"use client";

import React from "react";
import { Box, Title, Text, Stack } from "@mantine/core";

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
}

export function SectionHeading({ eyebrow, title, description, align = "left" }: SectionHeadingProps) {
  return (
    <Box mb="lg" style={{ textAlign: align }}>
      <Stack gap={4} align={align === "center" ? "center" : "flex-start"}>
        {eyebrow && (
          <Text size="xs" fw={700} tt="uppercase" c="codeva.6" style={{ letterSpacing: "0.08em" }}>
            {eyebrow}
          </Text>
        )}
        <Title order={2} size="h3" fw={700} c="var(--text-primary)" style={{ letterSpacing: "-0.01em" }}>
          {title}
        </Title>
        {description && (
          <Text size="sm" c="dimmed" style={{ maxWidth: align === "center" ? 560 : 640 }} lh={1.5}>
            {description}
          </Text>
        )}
      </Stack>
    </Box>
  );
}
