"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  Grid,
  SimpleGrid,
  Title,
  Text,
  TextInput,
  Button,
  Alert,
  Timeline,
  Badge,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import {
  Search,
  CheckCircle2,
  Clock,
  Wrench,
  AlertCircle,
  Laptop,
  User,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AppCard,
  StatusBadge,
} from "@/components/ui";

function TrackingContent() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<any>(null);

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      serviceNumber: searchParams.get("sn") || "",
      phoneLast4: searchParams.get("p") || "",
    },
    validate: {
      serviceNumber: (val) =>
        val.trim().length === 0
          ? "Nomor tanda terima nota servis wajib diisi."
          : null,
      phoneLast4: (val) =>
        val.trim().length !== 4
          ? "Wajib tepat 4 digit terakhir nomor telepon terdaftar."
          : null,
    },
  });

  // Auto-search if URL parameters are provided
  useEffect(() => {
    const sn = searchParams.get("sn");
    const p = searchParams.get("p");
    if (sn && p && p.length === 4) {
      executeSearch(sn, p);
    }
  }, [searchParams]);

  async function executeSearch(sn: string, p: string) {
    setErrorMsg("");
    setResult(null);

    const cleanService = sn.trim().toUpperCase();
    const cleanLast4 = p.trim();

    if (!cleanService || cleanLast4.length !== 4) return;

    setLoading(true);
    try {
      const res = await fetch("/api/v1/tracking/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceNumber: cleanService,
          phoneLast4: cleanLast4,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(
          data.message ||
            "Data servis tidak ditemukan. Mohon periksa kembali nomor nota dan digit nomor telepon kamu."
        );
      } else {
        setResult(data.data);
      }
    } catch {
      setErrorMsg(
        "Koneksi ke server layanan terganggu. Mohon periksa jaringan dan coba beberapa saat lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(values: typeof form.values) {
    executeSearch(values.serviceNumber, values.phoneLast4);
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Pelacakan Servis"
        title="Lacak Status Nota Servis"
        description="Pantau perkembangan pengerjaan unit laptop, catatan teknisi, dan estimasi waktu selesai."
      />

      <Stack gap="xl">
        {/* Search Bar Form Card */}
        <AppCard p="lg">
          <form onSubmit={form.onSubmit(handleFormSubmit)}>
            <Grid gutter="md" align="flex-end">
              <Grid.Col span={{ base: 12, sm: 6 }}>
                <TextInput
                  label="Nomor Tiket / Booking"
                  placeholder="Contoh: TKT-7B29E1 atau BKG-20261112-0001"
                  required
                  key={form.key("serviceNumber")}
                  {...form.getInputProps("serviceNumber")}
                  styles={{
                    input: {
                      fontFamily: "monospace",
                      backgroundColor: "var(--surface-elevated)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    },
                  }}
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 3 }}>
                <TextInput
                  label="4 Digit Terakhir No. HP"
                  placeholder="Contoh: 0216"
                  maxLength={4}
                  required
                  key={form.key("phoneLast4")}
                  {...form.getInputProps("phoneLast4")}
                  styles={{
                    input: {
                      fontFamily: "monospace",
                      backgroundColor: "var(--surface-elevated)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    },
                  }}
                />
              </Grid.Col>

              <Grid.Col span={{ base: 12, sm: 3 }}>
                <Button
                  type="submit"
                  color="codeva"
                  fullWidth
                  loading={loading}
                  leftSection={<Search size={16} />}
                >
                  Periksa Status
                </Button>
              </Grid.Col>
            </Grid>
          </form>
        </AppCard>

        {/* Error Callout */}
        {errorMsg && (
          <Alert
            color="red"
            variant="light"
            icon={<AlertCircle size={16} />}
            title="Pencarian Tidak Ditemukan"
          >
            {errorMsg}
          </Alert>
        )}

        {/* Real Digital Repair Docket Result */}
        {result && (
          <Stack gap="lg">
            {/* Docket Header Card */}
            <AppCard p="lg">
              <Stack gap="md">
                <Group justify="space-between" align="flex-start" wrap="wrap">
                  <Stack gap={4}>
                    <Group gap="xs">
                      <Badge
                        color="gray"
                        variant="light"
                        size="sm"
                        style={{ fontFamily: "monospace" }}
                      >
                        {result.serviceNumber}
                      </Badge>
                      <Text size="xs" c="dimmed">
                        Pemilik:{" "}
                        <Text span fw={600} c="var(--text-primary)">
                          {result.customerMaskedName}
                        </Text>
                      </Text>
                    </Group>
                    <Title order={2} size="h3" fw={800} c="var(--text-primary)">
                      {result.device.brand} {result.device.model}
                    </Title>
                    <Text size="xs" c="dimmed">
                      Jenis: {result.device.type} • Diterima:{" "}
                      {new Date(result.receivedAt).toLocaleDateString("id-ID", {
                        dateStyle: "medium",
                      })}
                    </Text>
                  </Stack>

                  <StatusBadge
                    status={result.statusLabel}
                    label={result.statusLabel}
                    size="md"
                  />
                </Group>

                {/* Docket Body: Issue & Work Details */}
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md" mt="xs">
                  <Box
                    p="md"
                    style={{
                      borderRadius: 8,
                      backgroundColor: "var(--surface-elevated)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Text
                      size="xs"
                      fw={700}
                      tt="uppercase"
                      c="dimmed"
                      mb={6}
                      style={{ letterSpacing: "0.06em" }}
                    >
                      Keluhan Awal Pelanggan
                    </Text>
                    <Text size="sm" c="var(--text-primary)" lh={1.5}>
                      "{result.device.reportedIssue}"
                    </Text>
                  </Box>

                  <Box
                    p="md"
                    style={{
                      borderRadius: 8,
                      backgroundColor: "var(--surface-elevated)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Text
                      size="xs"
                      fw={700}
                      tt="uppercase"
                      c="dimmed"
                      mb={6}
                      style={{ letterSpacing: "0.06em" }}
                    >
                      Catatan Teknisi Meja Kerja
                    </Text>
                    <Text size="sm" c="var(--text-primary)" lh={1.5}>
                      {result.technicianNotes ||
                        "Unit sedang ditangani oleh teknisi kami."}
                    </Text>
                  </Box>
                </SimpleGrid>

                {result.estimatedCompletion && (
                  <Group
                    justify="space-between"
                    align="center"
                    pt="sm"
                    style={{
                      borderTop: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Group gap="xs">
                      <Clock size={16} style={{ color: "var(--brand-green)" }} />
                      <Text size="xs" c="dimmed">
                        Estimasi Siap Diambil:{" "}
                        <Text span fw={700} c="var(--text-primary)">
                          {new Date(result.estimatedCompletion).toLocaleDateString(
                            "id-ID",
                            { dateStyle: "full" }
                          )}
                        </Text>
                      </Text>
                    </Group>

                    <Button
                      component={Link}
                      href={`/complaints?sn=${encodeURIComponent(
                        result.serviceNumber
                      )}`}
                      variant="subtle"
                      color="gray"
                      size="xs"
                      leftSection={<MessageSquare size={14} />}
                    >
                      Ada kendala dengan nota ini?
                    </Button>
                  </Group>
                )}
              </Stack>
            </AppCard>

            {/* Chronological Service Progression Timeline */}
            <AppCard p="lg">
              <Stack gap="md">
                <Group gap="xs">
                  <Clock size={18} style={{ color: "var(--brand-green)" }} />
                  <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                    Linimasa Riwayat Pengerjaan Unit
                  </Title>
                </Group>

                <Timeline
                  active={result.history.length - 1}
                  bulletSize={24}
                  lineWidth={2}
                  color="codeva"
                  mt="xs"
                >
                  {result.history.map((item: any, idx: number) => (
                    <Timeline.Item
                      key={idx}
                      bullet={<CheckCircle2 size={14} />}
                      title={
                        <Group gap="xs">
                          <Text size="sm" fw={700} c="var(--text-primary)">
                            {item.label}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {new Date(item.timestamp).toLocaleString("id-ID", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </Text>
                        </Group>
                      }
                    >
                      {(item.publicNote || item.note) && (
                        <Text size="xs" c="dimmed" mt={4}>
                          {item.publicNote || item.note}
                        </Text>
                      )}
                    </Timeline.Item>
                  ))}
                </Timeline>
              </Stack>
            </AppCard>
          </Stack>
        )}
      </Stack>
    </PageContainer>
  );
}

export default function TrackingPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <Box py="xl" style={{ textAlign: "center" }}>
            <Text size="xs" c="dimmed">
              Memuat formulir pelacakan nota servis...
            </Text>
          </Box>
        </PageContainer>
      }
    >
      <TrackingContent />
    </Suspense>
  );
}
