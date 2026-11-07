"use client";

import React from "react";
import { Divider, DividerProps } from "@mantine/core";

export function SectionDivider({ my = "xl", ...props }: DividerProps) {
  return <Divider color="#E9E5EE" my={my} {...props} />;
}
