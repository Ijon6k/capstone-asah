"use client";

import React from "react";
import { Button, ButtonProps } from "@mantine/core";

export function PrimaryButton({ children, color = "codeva", radius = "md", ...props }: ButtonProps) {
  return (
    <Button color={color} variant="filled" radius={radius} {...props}>
      {children}
    </Button>
  );
}

export function SecondaryButton({ children, color = "codeva", radius = "md", ...props }: ButtonProps) {
  return (
    <Button color={color} variant="light" radius={radius} {...props}>
      {children}
    </Button>
  );
}

export function SubtleButton({ children, color = "gray", radius = "md", ...props }: ButtonProps) {
  return (
    <Button color={color} variant="subtle" radius={radius} {...props}>
      {children}
    </Button>
  );
}
