"use client";

import React from "react";
import { Paper, PaperProps } from "@mantine/core";

export interface AppCardProps extends PaperProps {
  children: React.ReactNode;
  interactive?: boolean;
}

export function AppCard({ children, interactive = false, style, className = "", ...props }: AppCardProps) {
  return (
    <Paper
      withBorder
      p="lg"
      radius="md"
      style={{
        backgroundColor: "var(--surface-card)",
        borderColor: "var(--border-subtle)",
        transition: interactive
          ? "transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease"
          : undefined,
        ...(interactive
          ? {
              cursor: "pointer",
            }
          : {}),
        ...style,
      }}
      className={`app-card ${className}`}
      {...props}
    >
      {children}
    </Paper>
  );
}
