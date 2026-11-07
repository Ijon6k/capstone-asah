"use client";

import React from "react";
import { Stack, Text, Title, Button, Loader, Box } from "@mantine/core";
import { AlertCircle, HelpCircle } from "lucide-react";
import { AppCard } from "./AppCard";

export interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Memuat data..." }: LoadingStateProps) {
  return (
    <Box py="xl">
      <Stack align="center" gap="sm">
        <Loader size="md" color="codeva" type="dots" />
        <Text size="xs" c="dimmed">
          {message}
        </Text>
      </Stack>
    </Box>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ title = "Terjadi Kendala", message, onRetry }: ErrorStateProps) {
  return (
    <AppCard p="xl">
      <Stack align="center" gap="xs" style={{ textAlign: "center" }}>
        <AlertCircle size={32} className="text-rose-500" />
        <Title order={4} size="h5" fw={700} c="var(--text-primary)">
          {title}
        </Title>
        <Text size="xs" c="dimmed" style={{ maxWidth: 420 }}>
          {message}
        </Text>
        {onRetry && (
          <Button variant="light" color="codeva" size="xs" mt="sm" onClick={onRetry}>
            Coba Lagi
          </Button>
        )}
      </Stack>
    </AppCard>
  );
}

export interface EmptyStateProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({ title, message, actionLabel, onAction, icon }: EmptyStateProps) {
  return (
    <AppCard p="xl">
      <Stack align="center" gap="xs" style={{ textAlign: "center" }}>
        {icon || <HelpCircle size={32} style={{ color: "var(--text-muted)" }} />}
        <Title order={4} size="h5" fw={700} c="var(--text-primary)">
          {title}
        </Title>
        <Text size="xs" c="dimmed" style={{ maxWidth: 420 }}>
          {message}
        </Text>
        {actionLabel && onAction && (
          <Button variant="light" color="codeva" size="xs" mt="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </Stack>
    </AppCard>
  );
}
