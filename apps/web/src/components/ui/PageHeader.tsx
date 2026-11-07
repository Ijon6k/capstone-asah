"use client";

import React from "react";
import { Box, Title, Text, Group, Stack } from "@mantine/core";

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function PageHeader({ eyebrow, title, description, action }: PageHeaderProps) {
  return (
    <Box mb="xl">
      <Group justify="space-between" align="flex-end" gap="md">
        <Stack gap={6} style={{ maxWidth: 680 }}>
          {eyebrow && (
            <Text size="xs" fw={700} tt="uppercase" c="codeva.6" style={{ letterSpacing: "0.08em" }}>
              {eyebrow}
            </Text>
          )}
          <Title order={1} size="h2" fw={800} c="var(--text-primary)" style={{ letterSpacing: "-0.02em" }}>
            {title}
          </Title>
          {description && (
            <Text size="sm" c="dimmed" lh={1.6}>
              {description}
            </Text>
          )}
        </Stack>
        {action && <Box>{action}</Box>}
      </Group>
    </Box>
  );
}
