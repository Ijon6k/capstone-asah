"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  SimpleGrid,
  Title,
  Text,
  TextInput,
  Select,
  Textarea,
  Button,
  Alert,
  ThemeIcon,
  Badge,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import {
  MessageSquareQuote,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  Clock,
  Phone,
  ArrowLeft,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AppCard,
} from "@/components/ui";

function ComplaintsContent() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [ticketResult, setTicketResult] = useState<any>(null);

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      customerName: "",
      customerPhone: "",
      serviceNumber: searchParams.get("sn") || "",
      category: "Kualitas Servis",
      description: "",
    },
    validate: {
      customerName: (val) =>
        val.trim().length === 0 ? "Nama lengkap wajib diisi." : null,
      customerPhone: (val) =>
        val.trim().length < 8 ? "Nomor telepon/WhatsApp minimal 8 digit." : null,
      description: (val) =>
        val.trim().length < 10
          ? "Uraian kendala minimal 10 karakter agar teknisi memahami masalah."
          : null,
    },
  });

  useEffect(() => {
    const sn = searchParams.get("sn");
    if (sn) form.setFieldValue("serviceNumber", sn);
  }, [searchParams]);

  async function handleFormSubmit(values: typeof form.values) {
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: values.customerName.trim(),
          customerPhone: values.customerPhone.trim(),
          serviceNumber: values.serviceNumber.trim() || undefined,
          category: values.category,
          description: values.description.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(
          data.message ||
            "Gagal mengirimkan laporan kendala. Mohon periksa kembali isian formulir kamu."
        );
      } else {
        setTicketResult(data.data);
      }
    } catch {
      setErrorMsg(
        "Koneksi ke server terputus. Mohon periksa jaringan dan coba beberapa saat lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Klaim Garansi & Keluhan"
        title="Pusat Resolusi Servis & Eskalasi Garansi"
        description="Setiap perbaikan di Codeva dilindungi garansi resmi. Jika hasil servis kurang memuaskan atau kendala yang sama kambuh kembali, laporkan di sini untuk penanganan prioritas."
      />

      {ticketResult ? (
        /* Success Docket */
        <AppCard p="xl">
          <Stack gap="lg">
            <Group gap="md" align="flex-start">
              <ThemeIcon
                color="codeva"
                variant="light"
                size={48}
                radius="md"
              >
                <CheckCircle2 size={28} />
              </ThemeIcon>
              <Stack gap={2}>
                <Title order={2} size="h3" fw={700} c="var(--text-primary)">
                  Tiket Resolusi Resmi Berhasil Diterbitkan
                </Title>
                <Text size="sm" c="dimmed">
                  Laporan kamu telah masuk ke antrean prioritas koordinator teknis dan manajemen Codeva.
                </Text>
              </Stack>
            </Group>

            <Box
              p="md"
              style={{
                borderRadius: 8,
                backgroundColor: "var(--surface-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <Group justify="space-between" align="center" wrap="wrap">
                <Box>
                  <Text size="xs" tt="uppercase" c="dimmed" fw={700}>
                    Nomor Tiket Resolusi
                  </Text>
                  <Text
                    size="xl"
                    fw={800}
                    c="codeva.6"
                    style={{ fontFamily: "monospace", letterSpacing: "0.04em" }}
                  >
                    {ticketResult.ticketNumber}
                  </Text>
                </Box>
                <Box style={{ textAlign: "right" }}>
                  <Badge color="yellow" variant="light" size="md">
                    Dalam Antrean Evaluasi
                  </Badge>
                  <Text size="xs" c="dimmed" mt={4}>
                    Target respon: Maksimal 1x24 jam kerja
                  </Text>
                </Box>
              </Group>
            </Box>

            <Box pt="xs" style={{ borderTop: "1px solid var(--border-subtle)" }}>
              <Text size="xs" fw={700} c="var(--text-primary)" mb={6}>
                Langkah Selanjutnya:
              </Text>
              <Stack gap={4} style={{ fontSize: "13px", color: "var(--text-secondary)" }}>
                <Text size="xs">
                  • Tim koordinator teknis kami akan menghubungi nomor WhatsApp terdaftar untuk verifikasi kendala.
                </Text>
                <Text size="xs">
                  • Tunjukkan nomor tiket di atas saat kamu datang langsung ke meja outlet servis.
                </Text>
                <Text size="xs">
                  • Unit yang masih dalam masa garansi resmi tidak dikenakan biaya diagnosa ulang.
                </Text>
              </Stack>
            </Box>

            <Group gap="xs" pt="sm">
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setTicketResult(null);
                  form.reset();
                }}
              >
                Ajukan Tiket Lain
              </Button>
              <Button component={Link} href="/" variant="light" color="codeva" size="sm">
                Kembali ke Beranda
              </Button>
            </Group>
          </Stack>
        </AppCard>
      ) : (
        /* Form & Policy Layout */
        <SimpleGrid cols={{ base: 1, md: 12 }} spacing="xl">
          {/* Main Form (8 Cols) */}
          <Box style={{ gridColumn: "span 8" }}>
            <AppCard p="lg">
              <form onSubmit={form.onSubmit(handleFormSubmit)}>
                <Stack gap="md">
                  {errorMsg && (
                    <Alert
                      color="red"
                      variant="light"
                      icon={<AlertCircle size={16} />}
                      title="Gagal Mengirim"
                    >
                      {errorMsg}
                    </Alert>
                  )}

                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                    <TextInput
                      label="Nama Lengkap Pelanggan"
                      placeholder="Contoh: Budi Santoso"
                      required
                      key={form.key("customerName")}
                      {...form.getInputProps("customerName")}
                    />

                    <TextInput
                      label="Nomor WhatsApp / Telepon Aktif"
                      placeholder="Contoh: 081234567890"
                      required
                      key={form.key("customerPhone")}
                      {...form.getInputProps("customerPhone")}
                    />
                  </SimpleGrid>

                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                    <TextInput
                      label="Nomor Nota Servis (Jika Ada)"
                      placeholder="Contoh: SRV-2026-0042"
                      description="Kosongkan bila belum memiliki nota servis"
                      key={form.key("serviceNumber")}
                      {...form.getInputProps("serviceNumber")}
                      styles={{
                        input: { fontFamily: "monospace" },
                      }}
                    />

                    <Select
                      label="Kategori Kendala"
                      required
                      data={[
                        { value: "Kualitas Servis", label: "Kualitas Pengerjaan (Masih Bermasalah)" },
                        { value: "Klaim Garansi", label: "Klaim Garansi Resmi (Kendala Kambuh)" },
                        { value: "Keterlambatan", label: "Keterlambatan dari Jadwal Estimasi" },
                        { value: "Kerusakan Tambahan", label: "Kerusakan Fisik atau Komponen Lain" },
                        { value: "Pelayanan Staf", label: "Pelayanan Staf / Komunikasi Teknisi" },
                        { value: "Lainnya", label: "Lainnya" },
                      ]}
                      key={form.key("category")}
                      {...form.getInputProps("category")}
                    />
                  </SimpleGrid>

                  <Textarea
                    label="Uraian Detail Kendala yang Terjadi"
                    placeholder="Jelaskan secara spesifik kronologi masalah, gejala yang dialami, dan kapan kendala tersebut muncul kembali..."
                    required
                    minRows={4}
                    key={form.key("description")}
                    {...form.getInputProps("description")}
                  />

                  <Group justify="flex-start" pt="xs">
                    <Button
                      type="submit"
                      color="codeva"
                      size="md"
                      loading={loading}
                      leftSection={<MessageSquareQuote size={18} />}
                    >
                      Kirimkan Laporan Kendala
                    </Button>
                  </Group>
                </Stack>
              </form>
            </AppCard>
          </Box>

          {/* SLA & Warranty Sidebox (4 Cols) */}
          <Box style={{ gridColumn: "span 4" }}>
            <Stack gap="md">
              <AppCard p="lg">
                <Stack gap="xs">
                  <Group gap="xs">
                    <ShieldAlert size={18} style={{ color: "var(--brand-green)" }} />
                    <Title order={3} size="h6" fw={700} c="var(--text-primary)">
                      Komitmen Penanganan Kami
                    </Title>
                  </Group>
                  <Text size="xs" c="dimmed" lh={1.6}>
                    Semua keluhan dicatat secara transparan di sistem database resmi Codeva dan langsung dimonitor oleh manajemen teknis.
                  </Text>
                  <Stack gap={6} mt={4} style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    <Text size="xs">
                      • <strong>Respon Cepat:</strong> Maksimal 1x24 jam kerja sejak laporan diterima.
                    </Text>
                    <Text size="xs">
                      • <strong>Antrean Prioritas:</strong> Unit langsung diperiksa di meja kerja tanpa mengantre ulang.
                    </Text>
                    <Text size="xs">
                      • <strong>Bebas Biaya:</strong> Gratis perbaikan ulang jika kerusakan masih dalam masa garansi resmi.
                    </Text>
                  </Stack>
                </Stack>
              </AppCard>

              <AppCard p="md" style={{ backgroundColor: "var(--surface-elevated)" }}>
                <Stack gap={4}>
                  <Text size="xs" fw={700} c="var(--text-primary)">
                    Butuh Bantuan Mendesak?
                  </Text>
                  <Text size="xs" c="dimmed" lh={1.5}>
                    Hubungi langsung saluran outlet kami di <strong>(021) 8089-2244</strong> atau kunjungi meja layanan kami di Gedung IT Hub Lt. 1.
                  </Text>
                </Stack>
              </AppCard>
            </Stack>
          </Box>
        </SimpleGrid>
      )}
    </PageContainer>
  );
}

export default function ComplaintsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <Box py="xl" style={{ textAlign: "center" }}>
            <Text size="xs" c="dimmed">
              Memuat formulir keluhan layanan...
            </Text>
          </Box>
        </PageContainer>
      }
    >
      <ComplaintsContent />
    </Suspense>
  );
}
