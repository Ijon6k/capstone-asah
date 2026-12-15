"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  SimpleGrid,
  Title,
  Text,
  Button,
  ThemeIcon,
} from "@mantine/core";
import {
  Calendar,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Search,
  MessageSquare,
} from "lucide-react";
import {
  PageContainer,
  SectionHeading,
  AppCard,
  ServiceCard,
} from "../components/ui";

export default function HomePage() {
  const services = [
    {
      title: "Diagnosa & Pemeriksaan Awal",
      description:
        "Pemeriksaan menyeluruh pada motherboard, baterai, layar, dan kelistrikan laptop sebelum menentukan langkah perbaikan.",
      priceEstimate: "Rp0 saat lanjut servis",
      duration: "30 menit",
    },
    {
      title: "Deep Cleaning & Thermal Paste",
      description:
        "Pembersihan debu kipas pendingin, heatsink, dan penggantian pasta termal pilihan agar suhu laptop tetap stabil.",
      priceEstimate: "Rp75.000 flat",
      duration: "60 menit",
    },
    {
      title: "Instalasi OS & Software",
      description:
        "Pemasangan sistem operasi Windows/Linux bersih, instalasi driver resmi produsen, dan pembersihan malware atau virus.",
      priceEstimate: "Rp100.000",
      duration: "60 menit",
    },
    {
      title: "Perbaikan Komponen / Motherboard",
      description:
        "Penanganan kerusakan IC power, reballing chipset, perbaikan jalur korsleting kena air, serta penggantian engsel atau layar.",
      priceEstimate: "Mulai Rp150.000",
      duration: "90 menit",
    },
  ];

  const workflowSteps = [
    {
      number: "01",
      title: "Serahkan Perangkat",
      description: "Datang langsung ke outlet atau buat janji lewat booking online agar slot teknisi disiapkan.",
    },
    {
      number: "02",
      title: "Pemeriksaan Meja",
      description: "Teknisi memeriksa fisik, kelistrikan, dan mendiagnosa gejala kerusakan langsung di depanmu.",
    },
    {
      number: "03",
      title: "Estimasi Biaya Jelas",
      description: "Kamu menerima rincian biaya suku cadang dan waktu pengerjaan sebelum perbaikan dimulai.",
    },
    {
      number: "04",
      title: "Pengerjaan Servis",
      description: "Teknisi mulai memperbaiki unit setelah kamu menyetujui estimasi. Status bisa dipantau online.",
    },
    {
      number: "05",
      title: "Pengujian & Selesai",
      description: "Perangkat melalui uji fungsi (QC) sebelum diserahkan lengkap dengan nota dan garansi tertulis.",
    },
  ];

  return (
    <Box>
      {/* 1. Hero Section: Editorial & Customer-Focused */}
      <section
        className="relative isolate overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
      >
        <PageContainer py={0}>
          <div className="py-8 sm:py-10 lg:w-[54%] lg:py-14">
            <Stack gap="lg">
              <Title
                order={1}
                size="h1"
                fw={800}
                c="var(--text-primary)"
                style={{
                  fontSize: "clamp(2rem, 3.6vw, 2.8rem)",
                  lineHeight: 1.15,
                  letterSpacing: "-0.03em",
                }}
              >
                Servis laptop dengan proses yang jelas.
              </Title>

              <Text size="md" c="var(--text-secondary)" lh={1.6} style={{ maxWidth: 620 }}>
                Mulai dari pemeriksaan unit hingga estimasi biaya, Anda mengetahui rincian tindakan dan harga sebelum pengerjaan dimulai. Ditangani teknisi berpengalaman dengan garansi tertulis.
              </Text>

              <Group gap="xs">
                <Button
                  component={Link}
                  href="/calendar"
                  size="sm"
                  color="codeva"
                  leftSection={<Calendar size={18} />}
                >
                  Booking Servis
                </Button>
                <Button
                  component={Link}
                  href="#layanan"
                  size="sm"
                  variant="default"
                >
                  Lihat Layanan
                </Button>
                <Button
                  component={Link}
                  href="/tracking"
                  size="sm"
                  variant="subtle"
                  color="gray"
                  leftSection={<Search size={16} />}
                >
                  Lacak Servis
                </Button>
              </Group>

              {/* Trust points */}
              <Group gap="xs" style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 16 }}>
                <Group gap={8} wrap="nowrap">
                  <CheckCircle2 size={16} style={{ color: "var(--brand-green)" }} />
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    Pemeriksaan Langsung di Meja
                  </Text>
                </Group>
                <Group gap={8} wrap="nowrap">
                  <CheckCircle2 size={16} style={{ color: "var(--brand-green)" }} />
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    Konfirmasi Biaya Sebelum Servis
                  </Text>
                </Group>
                <Group gap={8} wrap="nowrap">
                  <CheckCircle2 size={16} style={{ color: "var(--brand-green)" }} />
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    Garansi Tertulis 30–90 Hari
                  </Text>
                </Group>
              </Group>
            </Stack>
          </div>
        </PageContainer>

        <div
          className="pointer-events-none relative -z-10 h-48 bg-emerald-800 sm:h-64 lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[48%]
            [mask-image:linear-gradient(to_bottom,transparent,black_40%)]
            lg:[mask-image:linear-gradient(to_right,transparent_6%,black_55%)]"
        >
          <Image
            src="/hero.jpg"
            alt="Teknisi memperbaiki laptop dengan obeng"
            fill
            priority
            unoptimized
            className="object-cover object-[48%_58%] opacity-90 saturate-75 contrast-[.95]"
          />
        </div>
      </section>

      {/* 2. Services Section */}
      <Box id="layanan" style={{ scrollMarginTop: 112 }} py={{ base: 32, md: 48 }}>
        <PageContainer py={0}>
          <SectionHeading
            title="Layanan Servis"
            description="Kami menangani berbagai kerusakan laptop harian hingga perbaikan komponen mesin tingkat lanjut."
          />

          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
            {services.map((s) => (
              <ServiceCard
                key={s.title}
                title={s.title}
                description={s.description}
                priceEstimate={s.priceEstimate}
                duration={s.duration}
                actionHref="/calendar"
                actionLabel="Pilih Jadwal"
              />
            ))}
          </SimpleGrid>
        </PageContainer>
      </Box>

      {/* 3. Service Workflow: How It Works */}
      <Box py={{ base: 32, md: 48 }} style={{ backgroundColor: "var(--bg-subtle)" }}>
        <PageContainer py={0}>
          <SectionHeading
            title="Proses Servis"
            description="Proses pengerjaan transparan dari awal datang hingga unit kembali siap digunakan."
          />

          <SimpleGrid cols={{ base: 1, sm: 3, md: 5 }} spacing="md">
            {workflowSteps.map((step) => (
              <Box key={step.number}>
                <Text fw={700} size="md" c="var(--brand-green-hover)">
                  {step.number}
                </Text>
                <Title order={4} size="sm" fw={700} mt={6} mb={4} c="var(--text-primary)">
                  {step.title}
                </Title>
                <Text size="sm" c="var(--text-secondary)" lh={1.5}>
                  {step.description}
                </Text>
              </Box>
            ))}
          </SimpleGrid>
        </PageContainer>
      </Box>

      {/* 4. Transparency & Warranty Assurance */}
      <Box py={{ base: 32, md: 48 }}>
        <PageContainer py={0}>
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing={{ base: "xl", md: 32 }}>
            {/* Left: Price Policy */}
            <AppCard p="xl">
              <Stack gap="md">
                <Group gap="xs">
                  <ThemeIcon color="codeva" variant="light" size="lg" radius="md">
                    <Clock size={20} />
                  </ThemeIcon>
                  <Title order={3} size="h4" fw={700} c="var(--text-primary)">
                    Transparansi Biaya & Waktu
                  </Title>
                </Group>
                <Text size="sm" c="var(--text-secondary)" lh={1.6}>
                  Kami tidak melakukan penggantian suku cadang tanpa persetujuan pemilik. Rincian biaya disampaikan tertulis sebelum pembongkaran lebih lanjut:
                </Text>
                <Stack gap="xs">
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Pemeriksaan Meja:</strong> Gratis apabila kamu melanjutkan perbaikan unit di Codeva.
                    </Text>
                  </Group>
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Harga Suku Cadang:</strong> Menggunakan komponen original atau OEM bergaransi dengan nota resmi.
                    </Text>
                  </Group>
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Waktu Pengerjaan:</strong> Estimasi durasi disepakati di awal agar kamu bisa mengatur aktivitasmu.
                    </Text>
                  </Group>
                </Stack>
              </Stack>
            </AppCard>

            {/* Right: Warranty Policy */}
            <AppCard p="xl">
              <Stack gap="md">
                <Group gap="xs">
                  <ThemeIcon color="codeva" variant="light" size="lg" radius="md">
                    <ShieldCheck size={20} />
                  </ThemeIcon>
                  <Title order={3} size="h4" fw={700} c="var(--text-primary)">
                    Jaminan Garansi Tertulis
                  </Title>
                </Group>
                <Text size="sm" c="var(--text-secondary)" lh={1.6}>
                  Setiap servis di Codeva dilindungi garansi resmi yang tercatat di sistem:
                </Text>
                <Stack gap="xs">
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Garansi Jasa Servis:</strong> Berlaku selama 30 hari kalender sejak unit diserahkan kembali.
                    </Text>
                  </Group>
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Garansi Suku Cadang:</strong> Perlindungan 90 hari untuk penggantian sparepart baru (baterai, layar, keyboard).
                    </Text>
                  </Group>
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <CheckCircle2 size={16} style={{ color: "var(--brand-green)", marginTop: 2, flexShrink: 0 }} />
                    <Text size="sm" c="var(--text-secondary)">
                      <strong>Klaim Mudah:</strong> Cukup masukkan nomor nota servis di portal Klaim Garansi untuk pengajuan cepat.
                    </Text>
                  </Group>
                </Stack>
                <Group mt="xs">
                  <Button component={Link} href="/complaints" variant="light" color="codeva" size="xs">
                    Formulir Klaim Garansi
                  </Button>
                </Group>
              </Stack>
            </AppCard>
          </SimpleGrid>
        </PageContainer>
      </Box>

      {/* 5. Booking CTA Banner */}
      <Box py={{ base: 28, md: 40 }} style={{ backgroundColor: "var(--bg-subtle)", borderTop: "1px solid var(--border-subtle)" }}>
        <PageContainer py={0}>
          <AppCard
            p={{ base: "lg", md: "xl" }}
            style={{
              backgroundColor: "var(--surface-card)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Group justify="space-between" align="center" gap="lg" wrap="wrap">
              <Stack gap={6} style={{ maxWidth: 540 }}>
                <Title order={3} size="h3" fw={700} c="var(--text-primary)">
                  Siap Memperbaiki Laptopmu?
                </Title>
                <Text size="sm" c="var(--text-secondary)" lh={1.5}>
                  Pilih tanggal dan jam kedatangan yang kamu inginkan, atau tanyakan kendala laptopmu ke asisten virtual kami.
                </Text>
              </Stack>
              <Group gap="sm">
                <Button component={Link} href="/calendar" size="md" color="codeva" leftSection={<Calendar size={18} />}>
                  Pilih Jadwal Servis
                </Button>
                <Button component={Link} href="/chat" size="md" variant="default" leftSection={<MessageSquare size={16} />}>
                  Tanya Asisten
                </Button>
              </Group>
            </Group>
          </AppCard>
        </PageContainer>
      </Box>
    </Box>
  );
}
