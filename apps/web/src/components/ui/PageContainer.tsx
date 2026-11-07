"use client";

import React from "react";
import { Container, ContainerProps } from "@mantine/core";

export interface PageContainerProps extends ContainerProps {
  children: React.ReactNode;
  narrow?: boolean;
}

export function PageContainer({ children, narrow = false, py = "xl", ...props }: PageContainerProps) {
  return (
    <Container size={narrow ? "sm" : "lg"} py={py} px={{ base: "md", sm: "lg" }} {...props}>
      {children}
    </Container>
  );
}
