"use client";

import React from "react";
import Link from "next/link";
import { Stack, Title, Text, Group, Button, Badge } from "@mantine/core";
import { Clock, ArrowRight } from "lucide-react";
import { AppCard } from "./AppCard";

export interface ServiceCardProps {
  title: string;
  description: string;
  priceEstimate?: string;
  duration?: string;
  badge?: string;
  actionHref?: string;
  actionLabel?: string;
}

export function ServiceCard({
  title,
  description,
  priceEstimate,
  duration,
  badge,
  actionHref = "/calendar",
  actionLabel = "Pilih Jadwal",
}: ServiceCardProps) {
  return (
    <AppCard interactive p="lg" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <Stack justify="space-between" style={{ height: "100%" }} gap="md">
        <Stack gap="xs">
          <Group justify="space-between" align="flex-start">
            <Title order={3} size="h5" fw={700} c="var(--text-primary)">
              {title}
            </Title>
            {badge && (
              <Badge color="codeva" variant="light" size="sm" radius="sm">
                {badge}
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed" lh={1.6}>
            {description}
          </Text>
        </Stack>

        <Stack gap="xs">
          {(priceEstimate || duration) && (
            <Group justify="space-between" style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 10 }}>
              {priceEstimate && (
                <Text size="xs" fw={700} c="codeva.6">
                  {priceEstimate}
                </Text>
              )}
              {duration && (
                <Group gap={4}>
                  <Clock size={13} style={{ color: "var(--text-muted)" }} />
                  <Text size="xs" c="dimmed">
                    {duration}
                  </Text>
                </Group>
              )}
            </Group>
          )}

          <Button
            component={Link}
            href={actionHref}
            variant="light"
            color="codeva"
            size="xs"
            rightSection={<ArrowRight size={14} />}
            fullWidth
            radius="md"
          >
            {actionLabel}
          </Button>
        </Stack>
      </Stack>
    </AppCard>
  );
}
