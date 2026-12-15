import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ColorSchemeScript } from "@mantine/core";
import { MantineAppProvider } from "../providers/MantineAppProvider";
import { SiteHeader } from "../components/SiteHeader";
import { SiteFooter } from "../components/SiteFooter";
import "../styles/globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Codeva ServiceHub — Pusat Servis Laptop & Komputer",
  description:
    "Pusat perbaikan laptop dan komputer profesional. Konsultasi kerusakan, estimasi biaya transparan, booking jadwal teknisi, dan lacak progres pengerjaan unit.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={plusJakartaSans.variable} suppressHydrationWarning>
      <head>
        <ColorSchemeScript defaultColorScheme="light" />
      </head>
      <body className="min-h-screen flex flex-col font-sans antialiased selection:bg-emerald-200 selection:text-emerald-950">
        <MantineAppProvider>
          <SiteHeader />
          <main className="flex-1 flex flex-col">{children}</main>
          <SiteFooter />
        </MantineAppProvider>
      </body>
    </html>
  );
}
