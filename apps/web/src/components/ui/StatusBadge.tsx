"use client";

import React from "react";
import { Badge, BadgeProps } from "@mantine/core";

export type ServiceStatus =
  | "RECEIVED"
  | "DIAGNOSING"
  | "WAITING_APPROVAL"
  | "IN_PROGRESS"
  | "WAITING_PARTS"
  | "TESTING"
  | "READY_FOR_PICKUP"
  | "COMPLETED"
  | "CANCELLED"
  | "AVAILABLE"
  | "LIMITED"
  | "FULLY_BOOKED"
  | "CLOSED"
  | string;

interface StatusBadgeProps extends Omit<BadgeProps, "color"> {
  status: ServiceStatus;
  label?: string;
}

const statusMap: Record<string, { color: string; label: string }> = {
  RECEIVED: { color: "gray", label: "Unit Diterima" },
  DIAGNOSING: { color: "yellow", label: "Pemeriksaan Lab" },
  WAITING_APPROVAL: { color: "orange", label: "Menunggu Persetujuan" },
  IN_PROGRESS: { color: "teal", label: "Sedang Dikerjakan" },
  WAITING_PARTS: { color: "yellow", label: "Menunggu Suku Cadang" },
  TESTING: { color: "cyan", label: "Pengujian QC" },
  READY_FOR_PICKUP: { color: "codeva", label: "Siap Diambil" },
  COMPLETED: { color: "codeva", label: "Selesai & Diserahkan" },
  CANCELLED: { color: "red", label: "Dibatalkan" },
  CONFIRMED: { color: "codeva", label: "Terkonfirmasi" },
  AVAILABLE: { color: "codeva", label: "Tersedia" },
  LIMITED: { color: "yellow", label: "Slot Terbatas" },
  FULLY_BOOKED: { color: "red", label: "Penuh" },
  CLOSED: { color: "gray", label: "Tutup" },
};

export function StatusBadge({ status, label, size = "sm", variant = "light", ...props }: StatusBadgeProps) {
  const normalized = status.toUpperCase();
  const config = statusMap[normalized] || { color: "gray", label: label || status };
  const displayLabel = label || config.label;

  return (
    <Badge color={config.color} size={size} variant={variant} radius="sm" {...props}>
      {displayLabel}
    </Badge>
  );
}
