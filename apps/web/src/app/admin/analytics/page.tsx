"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  SimpleGrid,
  Title,
  Text,
  Badge,
  Tabs,
  Paper,
  Progress,
  Button,
  ActionIcon,
  Alert,
  Tooltip,
} from "@mantine/core";
import {
  BarChart3,
  TrendingUp,
  Cpu,
  Layers,
  Wrench,
  Calendar,
  AlertCircle,
  Clock,
  CheckCircle2,
  Database,
  ArrowLeft,
  RefreshCw,
  Sliders,
  ShieldAlert,
  HardDrive,
  Info,
} from "lucide-react";
import { PageContainer, AppCard } from "@/components/ui";

interface OperationalData {
  summary: {
    totalServices: number;
    totalBookings: number;
    activeTechnicians: number;
    totalComplaints: number;
  };
  servicesByStatus: Array<{ current_status: string; count: number }>;
  devicesByType: Array<{ device_type: string; count: number }>;
  devicesByBrand: Array<{ device_brand: string; count: number }>;
  bookingsByStatus: Array<{ status: string; count: number }>;
  technicianWorkloads: Array<{
    id: string;
    full_name: string;
    title: string;
    max_daily_capacity: number;
    today_active_bookings: number;
    upcoming_bookings: number;
  }>;
}

interface ForecastsData {
  models: Array<{
    model_name: string;
    display_name: string;
    version: string;
    status: string;
    artifact_filename: string;
    dataset_source: string;
    limitations: string;
  }>;
  serviceDemand: {
    isConfigured: boolean;
    status: string;
    horizon: string;
    forecasts: any[];
    emptyStateReason: string | null;
  };
  sparepartDemand: {
    isConfigured: boolean;
    status: string;
    horizon: string;
    forecasts: any[];
    emptyStateReason: string | null;
  };
}

interface DurationData {
  modelStatus: string;
  estimationStrategy: string;
  isMlPredictiveActive: boolean;
  deterministicDurations: Array<{
    code: string;
    categoryName: string;
    standardDurationMinutes: number;
    estimatedPriceIdr: number;
    ruleSource: string;
  }>;
  disclaimer: string;
}

interface IntegrationData {
  mode: string;
  isGatewayConfigured: boolean;
  status: string;
  message: string;
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>("operations");

  const [opsData, setOpsData] = useState<OperationalData | null>(null);
  const [forecastsData, setForecastsData] = useState<ForecastsData | null>(null);
  const [durationData, setDurationData] = useState<DurationData | null>(null);
  const [integrationData, setIntegrationData] = useState<IntegrationData | null>(null);

  useEffect(() => {
    checkAuthAndLoad();
  }, []);

  async function checkAuthAndLoad() {
    setLoading(true);
    try {
      const authRes = await fetch("/api/v1/auth/admin/me");
      const authJson = await authRes.json();
      if (!authRes.ok || !authJson.success) {
        router.push("/admin/login");
        return;
      }
      setCurrentUser(authJson.data);

      const [opsRes, fcastRes, durRes, intRes] = await Promise.all([
        fetch("/api/v1/admin/analytics/operational"),
        fetch("/api/v1/admin/analytics/forecasts"),
        fetch("/api/v1/admin/analytics/duration"),
        fetch("/api/v1/integration/status"),
      ]);

      if (opsRes.ok) {
        const j = await opsRes.json();
        setOpsData(j.data);
      }
      if (fcastRes.ok) {
        const j = await fcastRes.json();
        setForecastsData(j.data);
      }
      if (durRes.ok) {
        const j = await durRes.json();
        setDurationData(j.data);
      }
      if (intRes.ok) {
        const j = await intRes.json();
        setIntegrationData(j.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  const STATUS_COLORS: Record<string, string> = {
    RECEIVED: "blue",
    DIAGNOSING: "yellow",
    WAITING_PARTS: "orange",
    IN_PROGRESS: "teal",
    TESTING: "cyan",
    READY_FOR_PICKUP: "codeva",
    COMPLETED: "gray",
    CANCELLED: "red",
  };

  return (
    <Box py="lg" style={{ minHeight: "calc(100vh - 8rem)" }}>
      <PageContainer size="xl">
        <Stack gap="lg">
          {/* Top Header Command Bar */}
          <AppCard p="md">
            <Group justify="space-between" align="center" wrap="wrap">
              <Group gap="sm">
                <ActionIcon
                  component={Link}
                  href="/admin/inbox"
                  variant="subtle"
                  color="gray"
                  size="md"
                  aria-label="Kembali ke Konsol Inbox"
                >
                  <ArrowLeft size={16} />
                </ActionIcon>
                <Box
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    backgroundColor: "var(--brand-green)",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                    fontSize: "14px",
                  }}
                >
                  OA
                </Box>
                <Stack gap={1}>
                  <Group gap="xs">
                    <Title order={2} size="h5" fw={700} c="var(--text-primary)">
                      Owner & Operational Analytics
                    </Title>
                    <Badge color="gray" size="xs">
                      PostgreSQL 16 Standalone
                    </Badge>
                  </Group>
                  <Text size="xs" c="dimmed">
                    Analisis operasional riil, alokasi beban teknisi, dan transparansi status model Data Science.
                  </Text>
                </Stack>
              </Group>

              <ActionIcon
                variant="subtle"
                color="gray"
                size="md"
                onClick={checkAuthAndLoad}
                loading={loading}
                title="Segarkan Data"
              >
                <RefreshCw size={16} />
              </ActionIcon>
            </Group>
          </AppCard>

          {/* Integration Status Notice */}
          <Alert
            color="codeva"
            variant="light"
            icon={<Database size={16} />}
            title={`Mode Database: ${integrationData?.mode || "STANDALONE"}`}
          >
            <Text size="xs" c="dimmed">
              {integrationData?.message || "Berjalan pada instance PostgreSQL mandiri tanpa dependensi service eksternal."}
            </Text>
          </Alert>

          {/* Analytics Tabs */}
          <Tabs value={activeTab} onChange={(val) => val && setActiveTab(val)} color="codeva">
            <Tabs.List mb="md">
              <Tabs.Tab value="operations" leftSection={<BarChart3 size={14} />}>
                Operasional Riil
              </Tabs.Tab>
              <Tabs.Tab value="forecasting" leftSection={<TrendingUp size={14} />}>
                Peramalan Permintaan
              </Tabs.Tab>
              <Tabs.Tab value="duration" leftSection={<Clock size={14} />}>
                Durasi & SLA
              </Tabs.Tab>
              <Tabs.Tab value="models" leftSection={<Cpu size={14} />}>
                Metadata Kontrak AI/DS
              </Tabs.Tab>
            </Tabs.List>

            {/* TAB 1: OPERATIONAL ANALYTICS */}
            <Tabs.Panel value="operations">
              <Stack gap="lg">
                {/* KPI Cards */}
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
                  <AppCard p="md">
                    <Group justify="space-between" align="flex-start">
                      <Text size="xs" c="dimmed" fw={600}>
                        Total Nota Servis
                      </Text>
                      <Wrench size={16} style={{ color: "var(--brand-green)" }} />
                    </Group>
                    <Text size="xl" fw={800} c="var(--text-primary)" mt="xs">
                      {opsData?.summary.totalServices ?? 0}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      Tercatat di database ServiceHub
                    </Text>
                  </AppCard>

                  <AppCard p="md">
                    <Group justify="space-between" align="flex-start">
                      <Text size="xs" c="dimmed" fw={600}>
                        Reservasi Booking
                      </Text>
                      <Calendar size={16} style={{ color: "var(--brand-green)" }} />
                    </Group>
                    <Text size="xl" fw={800} c="var(--text-primary)" mt="xs">
                      {opsData?.summary.totalBookings ?? 0}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      Antrean reservasi online
                    </Text>
                  </AppCard>

                  <AppCard p="md">
                    <Group justify="space-between" align="flex-start">
                      <Text size="xs" c="dimmed" fw={600}>
                        Teknisi Bertugas
                      </Text>
                      <Cpu size={16} style={{ color: "var(--brand-green)" }} />
                    </Group>
                    <Text size="xl" fw={800} c="var(--text-primary)" mt="xs">
                      {opsData?.summary.activeTechnicians ?? 0}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      Teknisi status aktif meja kerja
                    </Text>
                  </AppCard>

                  <AppCard p="md">
                    <Group justify="space-between" align="flex-start">
                      <Text size="xs" c="dimmed" fw={600}>
                        Tiket Keluhan/Garansi
                      </Text>
                      <AlertCircle size={16} style={{ color: "var(--brand-green)" }} />
                    </Group>
                    <Text size="xl" fw={800} c="var(--text-primary)" mt="xs">
                      {opsData?.summary.totalComplaints ?? 0}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      Laporan garansi/komplain masuk
                    </Text>
                  </AppCard>
                </SimpleGrid>

                {/* Status Penanganan & Beban Teknisi */}
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                  {/* Status Distribusi */}
                  <AppCard p="lg">
                    <Group justify="space-between" mb="sm" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <Text size="sm" fw={700} c="var(--text-primary)">
                        Status Penanganan Servis
                      </Text>
                      <Badge color="gray" size="xs">
                        Aktual Database
                      </Badge>
                    </Group>

                    <Stack gap="xs">
                      {opsData?.servicesByStatus.map((s) => (
                        <Paper
                          key={s.current_status}
                          p="xs"
                          radius="sm"
                          withBorder
                          style={{ backgroundColor: "var(--surface-elevated)" }}
                        >
                          <Group justify="space-between">
                            <Badge color={STATUS_COLORS[s.current_status] || "gray"} size="xs">
                              {s.current_status}
                            </Badge>
                            <Text size="xs" fw={700} c="var(--text-primary)" style={{ fontFamily: "monospace" }}>
                              {s.count} Unit
                            </Text>
                          </Group>
                        </Paper>
                      ))}
                      {(!opsData?.servicesByStatus || opsData.servicesByStatus.length === 0) && (
                        <Text size="xs" c="dimmed" py="md" style={{ textAlign: "center" }}>
                          Belum ada unit servis terdaftar.
                        </Text>
                      )}
                    </Stack>
                  </AppCard>

                  {/* Beban Kerja Teknisi */}
                  <AppCard p="lg">
                    <Group justify="space-between" mb="sm" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <Text size="sm" fw={700} c="var(--text-primary)">
                        Beban Kerja Teknisi Meja Kerja
                      </Text>
                      <Badge color="gray" size="xs">
                        Batas Harian
                      </Badge>
                    </Group>

                    <Stack gap="sm">
                      {opsData?.technicianWorkloads.map((t) => {
                        const percentage = Math.min(
                          100,
                          Math.round((t.today_active_bookings / t.max_daily_capacity) * 100)
                        );
                        return (
                          <Paper
                            key={t.id}
                            p="xs"
                            radius="sm"
                            withBorder
                            style={{ backgroundColor: "var(--surface-elevated)" }}
                          >
                            <Group justify="space-between" mb={4}>
                              <Text size="xs" fw={700} c="var(--text-primary)">
                                {t.full_name}{" "}
                                <Text span c="dimmed" fw={400}>
                                  ({t.title})
                                </Text>
                              </Text>
                              <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
                                {t.today_active_bookings} / {t.max_daily_capacity} slot
                              </Text>
                            </Group>
                            <Progress
                              value={percentage}
                              color={percentage > 85 ? "red" : percentage > 50 ? "yellow" : "codeva"}
                              size="sm"
                              radius="xl"
                            />
                          </Paper>
                        );
                      })}
                    </Stack>
                  </AppCard>
                </SimpleGrid>

                {/* Jenis & Merek Perangkat */}
                <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                  <AppCard p="lg">
                    <Text size="sm" fw={700} c="var(--text-primary)" mb="xs">
                      Distribusi Jenis Perangkat
                    </Text>
                    <Stack gap="xs">
                      {opsData?.devicesByType.map((d) => (
                        <Paper
                          key={d.device_type}
                          p="xs"
                          radius="sm"
                          withBorder
                          style={{ backgroundColor: "var(--surface-elevated)" }}
                        >
                          <Group justify="space-between">
                            <Text size="xs" c="var(--text-primary)">
                              {d.device_type}
                            </Text>
                            <Text size="xs" fw={700} c="var(--text-primary)" style={{ fontFamily: "monospace" }}>
                              {d.count} Perangkat
                            </Text>
                          </Group>
                        </Paper>
                      ))}
                    </Stack>
                  </AppCard>

                  <AppCard p="lg">
                    <Text size="sm" fw={700} c="var(--text-primary)" mb="xs">
                      Merek Perangkat Dominan
                    </Text>
                    <Stack gap="xs">
                      {opsData?.devicesByBrand.map((b) => (
                        <Paper
                          key={b.device_brand}
                          p="xs"
                          radius="sm"
                          withBorder
                          style={{ backgroundColor: "var(--surface-elevated)" }}
                        >
                          <Group justify="space-between">
                            <Text size="xs" c="var(--text-primary)">
                              {b.device_brand}
                            </Text>
                            <Text size="xs" fw={700} c="var(--text-primary)" style={{ fontFamily: "monospace" }}>
                              {b.count} Unit
                            </Text>
                          </Group>
                        </Paper>
                      ))}
                    </Stack>
                  </AppCard>
                </SimpleGrid>
              </Stack>
            </Tabs.Panel>

            {/* TAB 2: FORECASTING */}
            <Tabs.Panel value="forecasting">
              <Stack gap="lg">
                <Alert
                  color="yellow"
                  variant="light"
                  icon={<ShieldAlert size={16} />}
                  title="Transparansi Kebijakan Data Science (Section 10 Boundary)"
                >
                  <Text size="xs" lh={1.6}>
                    Sesuai arahan teknis dan tata kelola etis: Sistem dilarang keras mempublikasikan angka peramalan fiktif atau dataset sintetis tiruan sebagai metrik operasional nyata. Fitur peramalan berikut berada dalam status terstruktur dan siap memproses data setelah dataset historis resmi disediakan oleh pemilik.
                  </Text>
                </Alert>

                {/* Service Demand Forecasting */}
                <AppCard p="lg">
                  <Stack gap="md">
                    <Group justify="space-between" align="flex-start" wrap="wrap">
                      <Stack gap={2}>
                        <Group gap="xs">
                          <TrendingUp size={16} style={{ color: "var(--brand-green)" }} />
                          <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                            Model Peramalan Permintaan Servis (Service Demand Forecasting)
                          </Title>
                        </Group>
                        <Text size="xs" c="dimmed">
                          Proyeksi volume perangkat servis harian/mingguan untuk optimasi alokasi teknisi.
                        </Text>
                      </Stack>
                      <Group gap="xs">
                        <Badge color="yellow" size="xs">
                          Status: {forecastsData?.serviceDemand.status}
                        </Badge>
                        <Badge color="gray" size="xs">
                          Horizon: {forecastsData?.serviceDemand.horizon}
                        </Badge>
                      </Group>
                    </Group>

                    <Paper
                      p="xl"
                      radius="md"
                      withBorder
                      style={{
                        backgroundColor: "var(--surface-elevated)",
                        textAlign: "center",
                      }}
                    >
                      <Stack align="center" gap="xs">
                        <HardDrive size={32} style={{ color: "var(--text-muted)" }} />
                        <Title order={4} size="h6" fw={700} c="var(--text-primary)">
                          Data Historis Deret Waktu Belum Dihubungkan
                        </Title>
                        <Text size="xs" c="dimmed" style={{ maxWidth: 440 }}>
                          {forecastsData?.serviceDemand.emptyStateReason}
                        </Text>
                        <Group gap="xs" mt="xs">
                          <Badge color="gray" size="xs">
                            Target: service_demand_model.joblib
                          </Badge>
                          <Badge color="gray" size="xs">
                            Algoritma: HistGradientBoosting / SARIMAX
                          </Badge>
                        </Group>
                      </Stack>
                    </Paper>
                  </Stack>
                </AppCard>

                {/* Sparepart Demand Forecasting */}
                <AppCard p="lg">
                  <Stack gap="md">
                    <Group justify="space-between" align="flex-start" wrap="wrap">
                      <Stack gap={2}>
                        <Group gap="xs">
                          <Sliders size={16} style={{ color: "var(--brand-green)" }} />
                          <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                            Model Kebutuhan Suku Cadang (Sparepart Inventory Forecasting)
                          </Title>
                        </Group>
                        <Text size="xs" c="dimmed">
                          Proyeksi kebutuhan panel LCD, baterai, RAM, SSD, dan thermal paste.
                        </Text>
                      </Stack>
                      <Group gap="xs">
                        <Badge color="yellow" size="xs">
                          Status: {forecastsData?.sparepartDemand.status}
                        </Badge>
                        <Badge color="gray" size="xs">
                          Horizon: {forecastsData?.sparepartDemand.horizon}
                        </Badge>
                      </Group>
                    </Group>

                    <Paper
                      p="xl"
                      radius="md"
                      withBorder
                      style={{
                        backgroundColor: "var(--surface-elevated)",
                        textAlign: "center",
                      }}
                    >
                      <Stack align="center" gap="xs">
                        <Layers size={32} style={{ color: "var(--text-muted)" }} />
                        <Title order={4} size="h6" fw={700} c="var(--text-primary)">
                          Log Mutasi Stok Gudang Belum Disediakan
                        </Title>
                        <Text size="xs" c="dimmed" style={{ maxWidth: 440 }}>
                          {forecastsData?.sparepartDemand.emptyStateReason}
                        </Text>
                        <Group gap="xs" mt="xs">
                          <Badge color="gray" size="xs">
                            Target: sparepart_demand_model.joblib
                          </Badge>
                          <Badge color="gray" size="xs">
                            Algoritma: RandomForest / Poisson Regressor
                          </Badge>
                        </Group>
                      </Stack>
                    </Paper>
                  </Stack>
                </AppCard>
              </Stack>
            </Tabs.Panel>

            {/* TAB 3: DURATION & SLA */}
            <Tabs.Panel value="duration">
              <AppCard p="lg">
                <Stack gap="md">
                  <Group justify="space-between" align="flex-start" wrap="wrap">
                    <Stack gap={2}>
                      <Group gap="xs">
                        <Clock size={16} style={{ color: "var(--brand-green)" }} />
                        <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                          Mesin Estimasi Durasi Pengerjaan & SLA Layanan
                        </Title>
                      </Group>
                      <Text size="xs" c="dimmed">
                        Strategi aktif: <strong>{durationData?.estimationStrategy || "DETERMINISTIC_SLA"}</strong>
                      </Text>
                    </Stack>
                    <Badge color="gray" size="xs">
                      Model ML: {durationData?.modelStatus || "UNCONFIGURED"}
                    </Badge>
                  </Group>

                  <Alert color="blue" variant="light" icon={<Info size={16} />}>
                    <Text size="xs">{durationData?.disclaimer}</Text>
                  </Alert>

                  <Text size="xs" fw={700} c="var(--text-primary)" mt="xs">
                    Katalog Durasi Standar Laboratorium (Service Catalog SLA)
                  </Text>

                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
                    {durationData?.deterministicDurations.map((d) => (
                      <Paper
                        key={d.code}
                        p="md"
                        radius="md"
                        withBorder
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <Group justify="space-between">
                          <Box>
                            <Text size="xs" fw={700} c="var(--text-primary)">
                              {d.categoryName}
                            </Text>
                            <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
                              {d.code}
                            </Text>
                          </Box>
                          <Box style={{ textAlign: "right" }}>
                            <Text size="sm" fw={800} c="codeva.6" style={{ fontFamily: "monospace" }}>
                              {d.standardDurationMinutes} Menit
                            </Text>
                            <Text size="xs" c="dimmed">
                              Rp {d.estimatedPriceIdr.toLocaleString("id-ID")}
                            </Text>
                          </Box>
                        </Group>
                      </Paper>
                    ))}
                  </SimpleGrid>
                </Stack>
              </AppCard>
            </Tabs.Panel>

            {/* TAB 4: ML METADATA CONTRACTS */}
            <Tabs.Panel value="models">
              <AppCard p="lg">
                <Stack gap="md">
                  <Stack gap={2} mb="xs">
                    <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                      Kontrak 4 Model Resmi Codeva ServiceHub
                    </Title>
                    <Text size="xs" c="dimmed">
                      Daftar tata kelola model machine learning, versi artefak, dan batasan operasional.
                    </Text>
                  </Stack>

                  <Stack gap="md">
                    {forecastsData?.models.map((m) => (
                      <Paper
                        key={m.model_name}
                        p="md"
                        radius="md"
                        withBorder
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <Group justify="space-between" align="flex-start" mb="xs">
                          <Group gap="xs">
                            <Text size="sm" fw={700} c="var(--text-primary)">
                              {m.display_name}
                            </Text>
                            <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
                              ({m.model_name})
                            </Text>
                          </Group>

                          <Group gap="xs">
                            <Badge color="gray" size="xs">
                              {m.version}
                            </Badge>
                            <Badge
                              color={m.status === "READY" || m.status === "TRAINED" ? "codeva" : "yellow"}
                              size="xs"
                            >
                              {m.status}
                            </Badge>
                          </Group>
                        </Group>

                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mb="xs">
                          <Text size="xs" c="dimmed">
                            Artefak Biner: <strong style={{ fontFamily: "monospace", color: "var(--text-primary)" }}>{m.artifact_filename}</strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Sumber Dataset: <strong style={{ color: "var(--text-primary)" }}>{m.dataset_source}</strong>
                          </Text>
                        </SimpleGrid>

                        <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                          <Text size="xs" c="dimmed" fw={600} mb={2}>
                            Keterbatasan & Batas Operasional:
                          </Text>
                          <Text size="xs" c="var(--text-secondary)" lh={1.5}>
                            {m.limitations}
                          </Text>
                        </Paper>
                      </Paper>
                    ))}
                  </Stack>
                </Stack>
              </AppCard>
            </Tabs.Panel>
          </Tabs>
        </Stack>
      </PageContainer>
    </Box>
  );
}
