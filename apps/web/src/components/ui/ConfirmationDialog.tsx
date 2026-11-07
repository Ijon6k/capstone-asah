"use client";

import React from "react";
import { Modal, Text, Title, Group, Button, Stack } from "@mantine/core";

export interface ConfirmationDialogProps {
  opened: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmColor?: string;
  loading?: boolean;
}

export function ConfirmationDialog({
  opened,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  confirmColor = "codeva",
  loading = false,
}: ConfirmationDialogProps) {
  return (
    <Modal opened={opened} onClose={onClose} title={<Title order={4} size="h5">{title}</Title>} centered radius="md">
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          {message}
        </Text>
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose} disabled={loading} size="sm">
            {cancelLabel}
          </Button>
          <Button color={confirmColor} onClick={onConfirm} loading={loading} size="sm">
            {confirmLabel}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
