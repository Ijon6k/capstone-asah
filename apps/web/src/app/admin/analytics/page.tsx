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
  TextInput,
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
  Play,
  Check,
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
    file_present?: boolean;
    file_size?: string;
    modified_at?: string | null;
    loaded_in_memory?: boolean;
    classes?: string[];
    metrics?: Record<string, any>;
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

  const [testInput, setTestInput] = useState("layar laptop pecah dan bergaris setelah jatuh");
  const [testResult, setTestResult] = useState<any>(null);
  const [testingIntent, setTestingIntent] = useState(false);

  async function handleTestIntent() {
    if (!testInput.trim()) return;
    setTestingIntent(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/v1/admin/analytics/intent/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: testInput }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setTestResult(json.data);
      } else {
        setTestResult({ error: json.error || json.message || "Gagal inferensi" });
      }
    } catch (err: any) {
      setTestResult({ error: err.message || "Gagal menghubungi endpoint inferensi" });
    } finally {
      setTestingIntent(false);
    }
  }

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
                Operasional Servis
              </Tabs.Tab>
              <Tabs.Tab value="forecasting" leftSection={<TrendingUp size={14} />}>
                Peramalan
              </Tabs.Tab>
              <Tabs.Tab value="duration" leftSection={<Clock size={14} />}>
                Durasi & SLA
              </Tabs.Tab>
              <Tabs.Tab value="models" leftSection={<Cpu size={14} />}>
                Status Model ML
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
                  color="blue"
                  variant="light"
                  icon={<Info size={16} />}
                  title="Status Modul Peramalan"
                >
                  <Text size="xs" lh={1.6}>
                    Modul peramalan volume servis dan kebutuhan suku cadang. Menunggu pengunggahan berkas model (.joblib) dan data historis transaksi sebelum peramalan diaktifkan di dashboard.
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
                        <Badge
                          color={forecastsData?.serviceDemand.status === "READY" ? "codeva" : "gray"}
                          size="xs"
                        >
                          Status: {forecastsData?.serviceDemand.status === "READY" ? "READY" : "BELUM DIUNGGAH (NOT DEPLOYED)"}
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
                          Data Historis Transaksi Belum Dihubungkan
                        </Title>
                        <Text size="xs" c="dimmed" style={{ maxWidth: 440 }}>
                          {forecastsData?.serviceDemand.emptyStateReason}
                        </Text>
                        <Group gap="xs" mt="xs">
                          <Badge color="gray" size="xs">
                            Berkas Target: service_demand_model.joblib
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
                        <Badge
                          color={forecastsData?.sparepartDemand.status === "READY" ? "codeva" : "gray"}
                          size="xs"
                        >
                          Status: {forecastsData?.sparepartDemand.status === "READY" ? "READY" : "BELUM DIUNGGAH (NOT DEPLOYED)"}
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
                          Data Mutasi Inventori Belum Dihubungkan
                        </Title>
                        <Text size="xs" c="dimmed" style={{ maxWidth: 440 }}>
                          {forecastsData?.sparepartDemand.emptyStateReason}
                        </Text>
                        <Group gap="xs" mt="xs">
                          <Badge color="gray" size="xs">
                            Berkas Target: sparepart_demand_model.joblib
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
                    <Badge color={durationData?.isMlPredictiveActive ? "codeva" : "gray"} size="xs">
                      Model ML: {durationData?.isMlPredictiveActive ? "READY" : "BELUM DIUNGGAH (NOT DEPLOYED)"}
                    </Badge>
                  </Group>

                  <Alert color="blue" variant="light" icon={<Info size={16} />}>
                    <Text size="xs">{durationData?.disclaimer}</Text>
                  </Alert>

                  <Text size="xs" fw={700} c="var(--text-primary)" mt="xs">
                    Katalog Durasi Standar Operasional Servis (SLA)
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

            {/* TAB 4: STATUS MODEL MACHINE LEARNING */}
            <Tabs.Panel value="models">
              <AppCard p="lg">
                <Stack gap="md">
                  <Stack gap={2} mb="xs">
                    <Group justify="space-between" align="center">
                      <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                        Status & Pengawasan Model Machine Learning
                      </Title>
                      <Badge color="codeva" size="sm" variant="light">
                        {forecastsData?.models.filter((m) => m.status === "READY").length || 0} dari 4 Model Siap
                      </Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                      Status fisik berkas artefak biner (.joblib) di server dan pengujian inferensi real-time.
                    </Text>
                  </Stack>

                  <Stack gap="md">
                    {forecastsData?.models.map((m) => {
                      const isReady = m.status === "READY";
                      const isIntent = m.model_name === "intent_classifier";

                      return (
                        <Paper
                          key={m.model_name}
                          p="md"
                          radius="md"
                          withBorder
                          style={{
                            backgroundColor: "var(--surface-elevated)",
                            borderColor: isReady ? "var(--brand-green)" : "var(--border-subtle)",
                          }}
                        >
                          <Group justify="space-between" align="flex-start" mb="sm">
                            <Group gap="xs">
                              <Box
                                style={{
                                  width: 10,
                                  height: 10,
                                  borderRadius: "50%",
                                  backgroundColor: isReady ? "#10B981" : "#9CA3AF",
                                }}
                              />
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
                                color={isReady ? "codeva" : "gray"}
                                size="xs"
                                variant={isReady ? "filled" : "light"}
                              >
                                {isReady ? "READY (AKTIF DI MEMORI)" : "BELUM DIUNGGAH (NOT DEPLOYED)"}
                              </Badge>
                            </Group>
                          </Group>

                          <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="sm" mb="sm">
                            <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                              <Text size="xs" c="dimmed">Berkas Artefak:</Text>
                              <Text size="xs" fw={700} style={{ fontFamily: "monospace" }} c="var(--text-primary)">
                                {m.artifact_filename}
                              </Text>
                            </Paper>

                            <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                              <Text size="xs" c="dimmed">Status di Disk:</Text>
                              <Text size="xs" fw={700} c={m.file_present ? "var(--brand-green)" : "dimmed"}>
                                {m.file_present ? `Ditemukan (${m.file_size || "Aktif"})` : "File belum ada di models/"}
                              </Text>
                            </Paper>

                            <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                              <Text size="xs" c="dimmed">Terakhir Diperbarui:</Text>
                              <Text size="xs" fw={600} c="var(--text-secondary)">
                                {m.modified_at ? new Date(m.modified_at).toLocaleString("id-ID") : "-"}
                              </Text>
                            </Paper>
                          </SimpleGrid>

                          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mb="sm">
                            <Text size="xs" c="dimmed">
                              Sumber Data Latih: <strong style={{ color: "var(--text-primary)" }}>{m.dataset_source || "-"}</strong>
                            </Text>
                            <Text size="xs" c="dimmed">
                              Metrik Evaluasi:{" "}
                              <strong style={{ color: isReady ? "var(--brand-green)" : "var(--text-primary)" }}>
                                {m.metrics && typeof m.metrics === "object" && m.metrics.macro_f1
                                  ? `Macro F1: ${m.metrics.macro_f1} | Akurasi: ${Math.round((m.metrics.accuracy || 0) * 100)}%`
                                  : "Belum dievaluasi"}
                              </strong>
                            </Text>
                          </SimpleGrid>

                          <Paper p="xs" radius="sm" mb={isIntent && isReady ? "sm" : 0} style={{ backgroundColor: "var(--surface-card)" }}>
                            <Text size="xs" c="dimmed" fw={600} mb={2}>
                              Catatan Operasional & Batasan:
                            </Text>
                            <Text size="xs" c="var(--text-secondary)" lh={1.5}>
                              {m.limitations}
                            </Text>
                          </Paper>

                          {/* Interactive Live Inference Box untuk Intent Classifier */}
                          {isIntent && isReady && (
                            <Paper
                              p="sm"
                              radius="sm"
                              withBorder
                              style={{
                                backgroundColor: "var(--brand-green-tint, rgba(16, 185, 129, 0.05))",
                                borderColor: "var(--brand-green)",
                              }}
                            >
                              <Stack gap="xs">
                                <Group justify="space-between">
                                  <Group gap="xs">
                                    <Play size={14} style={{ color: "var(--brand-green)" }} />
                                    <Text size="xs" fw={700} c="var(--brand-green-dark, #065F46)">
                                      Uji Inferensi Model Langsung (Live Test)
                                    </Text>
                                  </Group>
                                  <Text size="xs" c="dimmed">
                                    Pipeline: LinearSVC + TF-IDF (1,2)
                                  </Text>
                                </Group>

                                <Group gap="xs" align="flex-end">
                                  <TextInput
                                    size="xs"
                                    style={{ flex: 1 }}
                                    placeholder="Ketik kalimat pelanggan, contoh: layar laptop bergaris setelah jatuh"
                                    value={testInput}
                                    onChange={(e) => setTestInput(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && handleTestIntent()}
                                  />
                                  <Button
                                    size="xs"
                                    color="codeva"
                                    loading={testingIntent}
                                    onClick={handleTestIntent}
                                    leftSection={<Play size={12} />}
                                  >
                                    Uji Prediksi
                                  </Button>
                                </Group>

                                {testResult && (
                                  <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                                    {testResult.error ? (
                                      <Text size="xs" c="red">
                                        Galat: {testResult.error}
                                      </Text>
                                    ) : (
                                      <Stack gap={4}>
                                        <Group justify="space-between">
                                          <Group gap="xs">
                                            <Text size="xs" c="dimmed">Hasil Prediksi Intent:</Text>
                                            <Badge color="codeva" size="sm" variant="filled">
                                              {testResult.intent}
                                            </Badge>
                                          </Group>
                                          <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
                                            Waktu inferensi: {testResult.inference_time_ms} ms
                                          </Text>
                                        </Group>
                                        {testResult.classes && testResult.classes.length > 0 && (
                                          <Group gap={4} mt={2}>
                                            <Text size="xs" c="dimmed" mr={4}>Kelas target:</Text>
                                            {testResult.classes.map((cls: string) => (
                                              <Badge
                                                key={cls}
                                                size="xs"
                                                variant={cls === testResult.intent ? "filled" : "outline"}
                                                color={cls === testResult.intent ? "codeva" : "gray"}
                                              >
                                                {cls}
                                              </Badge>
                                            ))}
                                          </Group>
                                        )}
                                      </Stack>
                                    )}
                                  </Paper>
                                )}
                              </Stack>
                            </Paper>
                          )}
                        </Paper>
                      );
                    })}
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
