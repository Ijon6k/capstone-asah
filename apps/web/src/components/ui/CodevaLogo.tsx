"use client";

import React from "react";
import Link from "next/link";
import styles from "./CodevaLogo.module.css";

export interface CodevaLogoProps {
  size?: "sm" | "md" | "lg";
  withSubtitle?: boolean;
}

const widths = { sm: 92, md: 108, lg: 132 };

export function CodevaLogo({ size = "md", withSubtitle = true }: CodevaLogoProps) {
  return (
    <Link
      href="/"
      aria-label="Codeva ServiceHub — Beranda"
      className={styles.brand}
      style={{ width: widths[size] }}
    >
      <span aria-hidden="true" className={styles.wordmark} />
      {withSubtitle && <span className={styles.subtitle}>ServiceHub</span>}
    </Link>
  );
}
