"use client";

import React from "react";
import { ActionIcon, useMantineColorScheme, useComputedColorScheme, Tooltip } from "@mantine/core";
import { Sun, Moon } from "lucide-react";

export function ThemeToggle({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const { setColorScheme } = useMantineColorScheme();
  const computedColorScheme = useComputedColorScheme("light", { getInitialValueInEffect: true });

  const isLight = computedColorScheme === "light";

  const toggle = () => {
    setColorScheme(isLight ? "dark" : "light");
  };

  return (
    <Tooltip label={isLight ? "Beralih ke Mode Gelap" : "Beralih ke Mode Terang"} withArrow>
      <ActionIcon
        onClick={toggle}
        variant="subtle"
        color="gray"
        size={size}
        aria-label="Ubah tema tampilan"
        radius="md"
        style={{
          color: "var(--text-secondary)",
        }}
      >
        {isLight ? <Moon size={18} strokeWidth={1.8} /> : <Sun size={18} strokeWidth={1.8} />}
      </ActionIcon>
    </Tooltip>
  );
}
