"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Box,
  Stack,
  Group,
  SimpleGrid,
  Title,
  Text,
  Button,
  Select,
  TextInput,
  Textarea,
  Badge,
  Loader,
  Alert,
  ActionIcon,
  Modal,
} from "@mantine/core";
import {
  Calendar as CalendarIcon,
  Clock,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowRight,
  Phone,
  Laptop,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AppCard,
  StatusBadge,
  LoadingState,
  ErrorState,
} from "@/components/ui";

interface ServiceCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  duration_minutes: number;
  estimated_price_idr: number;
}

interface CalendarDay {
  date: string;
  status: "available" | "limited" | "fully_booked" | "closed" | "past";
  activeTechnicians: number;
  bookedCount: number;
  dayOfWeek: number;
}

interface AvailableSlot {
  time: string;
  endTime: string;
  availableTechnicians: Array<{ id: string; name: string }>;
  capacity: number;
}

interface AvailabilityData {
  date: string;
  dayOfWeek: number;
  serviceDuration: number;
  categoryName: string;
  isPast: boolean;
  isClosed: boolean;
  totalActiveTechnicians: number;
  slots: AvailableSlot[];
  message?: string;
}

interface BookingResult {
  bookingNumber: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  serviceCategory: string;
  technicianName: string;
  customerName: string;
  customerPhone: string;
  status: string;
}

function formatDateIndo(dateStr: string): string {
  if (!dateStr) return "-";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString("id-ID", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function CalendarPage() {
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [currentYear, setCurrentYear] = useState<number>(new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(new Date().getMonth() + 1);

  // Selected date YYYY-MM-DD
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = (d.getMonth() + 1).toString().padStart(2, "0");
    const day = d.getDate().toString().padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([]);
  const [calendarLoading, setCalendarLoading] = useState<boolean>(true);

  // Slot availability
  const [availability, setAvailability] = useState<AvailabilityData | null>(null);
  const [slotLoading, setSlotLoading] = useState<boolean>(false);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);

  // Booking Form State
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [deviceInfo, setDeviceInfo] = useState<string>("");
  const [reportedIssue, setReportedIssue] = useState<string>("");
  const [customerNotes, setCustomerNotes] = useState<string>("");
  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<BookingResult | null>(null);

  // 1. Fetch Service Categories
  useEffect(() => {
    async function fetchCategories() {
      try {
        const res = await fetch("/api/v1/categories");
        if (res.ok) {
          const json = await res.json();
          if (json.data && json.data.length > 0) {
            setCategories(json.data);
            setSelectedCategory(json.data[0].id);
          }
        }
      } catch (err) {
        console.error("Gagal memuat kategori:", err);
      }
    }
    fetchCategories();
  }, []);

  // 2. Fetch Calendar Month Overview
  useEffect(() => {
    async function fetchCalendar() {
      setCalendarLoading(true);
      try {
        const res = await fetch(
          `/api/v1/availability/calendar?year=${currentYear}&month=${currentMonth}${
            selectedCategory ? `&categoryId=${selectedCategory}` : ""
          }`
        );
        if (res.ok) {
          const json = await res.json();
          setCalendarDays(json.data?.days || []);
        }
      } catch (err) {
        console.error("Gagal memuat data kalender:", err);
      } finally {
        setCalendarLoading(false);
      }
    }
    fetchCalendar();
  }, [currentYear, currentMonth, selectedCategory]);

  // 3. Fetch Slot Ketersediaan Tanggal Terpilih
  useEffect(() => {
    if (!selectedDate) return;
    async function fetchSlots() {
      setSlotLoading(true);
      setSelectedSlot(null);
      setBookingError(null);
      try {
        const res = await fetch(
          `/api/v1/availability?date=${selectedDate}${
            selectedCategory ? `&categoryId=${selectedCategory}` : ""
          }`
        );
        if (res.ok) {
          const json = await res.json();
          setAvailability(json.data || null);
        }
      } catch (err) {
        console.error("Gagal memuat slot:", err);
      } finally {
        setSlotLoading(false);
      }
    }
    fetchSlots();
  }, [selectedDate, selectedCategory]);

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const handleShortcut = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = (d.getMonth() + 1).toString().padStart(2, "0");
    const day = d.getDate().toString().padStart(2, "0");
    const dateStr = `${y}-${m}-${day}`;
    setSelectedDate(dateStr);
    setCurrentYear(y);
    setCurrentMonth(d.getMonth() + 1);
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !selectedCategory) return;
    setBookingSubmitting(true);
    setBookingError(null);

    try {
      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          categoryId: selectedCategory,
          bookingDate: selectedDate,
          startTime: selectedSlot.time,
          technicianId: selectedSlot.availableTechnicians[0]?.id || undefined,
          deviceInfo: deviceInfo || undefined,
          reportedIssue: reportedIssue || undefined,
          customerNotes: customerNotes || undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setBookingSuccess(json.data);
      } else {
        setBookingError(
          json.message || "Gagal membuat reservasi. Slot waktu mungkin baru saja terisi oleh pelanggan lain."
        );
        // Refresh availability
        const refresh = await fetch(
          `/api/v1/availability?date=${selectedDate}${
            selectedCategory ? `&categoryId=${selectedCategory}` : ""
          }`
        );
        if (refresh.ok) {
          const refJson = await refresh.json();
          setAvailability(refJson.data || null);
          setSelectedSlot(null);
        }
      }
    } catch (err: any) {
      setBookingError(err.message || "Terjadi kendala jaringan saat mengirimkan data reservasi.");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleDateString(
    "id-ID",
    { month: "long", year: "numeric" }
  );

  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);

  return (
    <PageContainer>
      {/* Page Header */}
      <PageHeader
        eyebrow="Jadwal & Reservasi"
        title="Pilih Jadwal Servis Laptop"
        description="Pilih jenis penanganan dan jam kedatangan yang sesuai. Reservasi online memberikan kepastian alokasi teknisi di meja outlet."
      />

      {/* Service Selection Bar */}
      <AppCard p="md" mb="xl">
        <SimpleGrid cols={{ base: 1, sm: 12 }} spacing="md" style={{ alignItems: "center" }}>
          <Box style={{ gridColumn: "span 7" }}>
            <Text size="xs" fw={700} tt="uppercase" c="codeva.6" mb={4}>
              Langkah 1: Jenis Penanganan
            </Text>
            <Select
              data={categories.map((c) => ({
                value: c.id,
                label: `${c.name} (Estimasi ${c.duration_minutes} menit)`,
              }))}
              value={selectedCategory}
              onChange={(val) => val && setSelectedCategory(val)}
              placeholder="Pilih jenis perbaikan"
              size="sm"
            />
          </Box>
          <Box style={{ gridColumn: "span 5" }}>
            <Group justify="flex-start" gap="xs" mt={{ base: "xs", sm: 20 }}>
              <Button
                variant={selectedDate === todayStr ? "filled" : "light"}
                color="codeva"
                size="xs"
                onClick={() => handleShortcut(0)}
              >
                Hari Ini
              </Button>
              <Button
                variant="light"
                color="codeva"
                size="xs"
                onClick={() => handleShortcut(1)}
              >
                Besok
              </Button>
              <Button
                variant="light"
                color="codeva"
                size="xs"
                onClick={() => handleShortcut(2)}
              >
                Lusa
              </Button>
            </Group>
          </Box>
        </SimpleGrid>
      </AppCard>

      {/* Booking Layout Grid */}
      <SimpleGrid cols={{ base: 1, md: 12 }} spacing="xl">
        {/* Left Column: Month Calendar */}
        <Box style={{ gridColumn: "span 7" }}>
          <AppCard p="lg">
            <Stack gap="md">
              <Group justify="space-between" align="center">
                <Group gap="xs">
                  <CalendarIcon size={18} style={{ color: "var(--brand-green)" }} />
                  <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                    {monthName}
                  </Title>
                </Group>
                <Group gap={6}>
                  <ActionIcon variant="subtle" color="gray" onClick={handlePrevMonth} title="Bulan Sebelumnya">
                    <ChevronLeft size={16} />
                  </ActionIcon>
                  <ActionIcon variant="subtle" color="gray" onClick={handleNextMonth} title="Bulan Berikutnya">
                    <ChevronRight size={16} />
                  </ActionIcon>
                </Group>
              </Group>

              {/* Day Headers */}
              <div className="grid grid-cols-7 gap-1 text-center font-medium text-xs text-gray-500 py-1 border-b border-gray-100">
                <span>Min</span>
                <span>Sen</span>
                <span>Sel</span>
                <span>Rab</span>
                <span>Kam</span>
                <span>Jum</span>
                <span>Sab</span>
              </div>

              {/* Calendar Grid */}
              {calendarLoading ? (
                <LoadingState message="Memperbarui ketersediaan jadwal..." />
              ) : (
                <div className="grid grid-cols-7 gap-1.5">
                  {/* Padding for first day of month */}
                  {calendarDays.length > 0 &&
                    Array.from({ length: calendarDays[0].dayOfWeek }).map((_, idx) => (
                      <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-md bg-transparent" />
                    ))}

                  {calendarDays.map((day) => {
                    const isSelected = day.date === selectedDate;
                    const dayNum = parseInt(day.date.split("-")[2], 10);
                    const isPast = day.status === "past";
                    const isClosed = day.status === "closed";
                    const isFullyBooked = day.status === "fully_booked";

                    let statusDotColor = "#10B981"; // available
                    if (day.status === "limited") statusDotColor = "#F59E0B";
                    if (isFullyBooked) statusDotColor = "#EF4444";
                    if (isClosed || isPast) statusDotColor = "#9CA3AF";

                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={isPast || isClosed}
                        onClick={() => setSelectedDate(day.date)}
                        style={{
                          height: 64,
                          borderRadius: 8,
                          padding: "6px 4px",
                          border: isSelected
                            ? "2px solid var(--brand-green)"
                            : "1px solid var(--border-subtle)",
                          backgroundColor: isSelected
                            ? "var(--brand-green-tint)"
                            : isPast
                            ? "var(--surface-elevated)"
                            : isClosed
                            ? "var(--bg-subtle)"
                            : "var(--surface-card)",
                          cursor: isPast || isClosed ? "not-allowed" : "pointer",
                          opacity: isPast ? 0.45 : 1,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "space-between",
                          transition: "all 120ms ease",
                        }}
                      >
                        <Text size="xs" fw={isSelected ? 700 : 500} c={isSelected ? "codeva.6" : "var(--text-primary)"}>
                          {dayNum}
                        </Text>
                        <div
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: "50%",
                            backgroundColor: statusDotColor,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Status Legend */}
              <Group gap="md" justify="center" pt="xs" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                <Group gap={4}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#10B981" }} />
                  <Text size="xs" c="dimmed">
                    Tersedia
                  </Text>
                </Group>
                <Group gap={4}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#F59E0B" }} />
                  <Text size="xs" c="dimmed">
                    Terbatas
                  </Text>
                </Group>
                <Group gap={4}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#EF4444" }} />
                  <Text size="xs" c="dimmed">
                    Penuh
                  </Text>
                </Group>
                <Group gap={4}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#9CA3AF" }} />
                  <Text size="xs" c="dimmed">
                    Libur / Lewat
                  </Text>
                </Group>
              </Group>
            </Stack>
          </AppCard>
        </Box>

        {/* Right Column: Slot Selection & Confirmation */}
        <Box style={{ gridColumn: "span 5" }}>
          <Stack gap="lg">
            {/* Slot Picker */}
            <AppCard p="lg">
              <Stack gap="md">
                <Group justify="space-between" align="flex-start">
                  <Stack gap={2}>
                    <Text size="xs" fw={700} tt="uppercase" c="codeva.6">
                      Langkah 2: Pilih Jam Kedatangan
                    </Text>
                    <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                      {formatDateIndo(selectedDate)}
                    </Title>
                  </Stack>
                  {availability && (
                    <Badge color="codeva" variant="light" size="xs">
                      {availability.totalActiveTechnicians} Teknisi Bertugas
                    </Badge>
                  )}
                </Group>

                {slotLoading ? (
                  <LoadingState message="Memuat jam ketersediaan..." />
                ) : availability && availability.slots && availability.slots.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {availability.slots.map((slot) => {
                      const isChosen = selectedSlot?.time === slot.time;
                      return (
                        <Button
                          key={slot.time}
                          variant={isChosen ? "filled" : "outline"}
                          color="codeva"
                          size="xs"
                          onClick={() => setSelectedSlot(slot)}
                          style={{
                            fontWeight: isChosen ? 700 : 500,
                          }}
                        >
                          {slot.time} – {slot.endTime}
                        </Button>
                      );
                    })}
                  </div>
                ) : (
                  <Alert color="gray" variant="light" title="Tidak ada slot tersedia">
                    {availability?.message || "Tidak ada jam operasional atau slot waktu pada tanggal ini."}
                  </Alert>
                )}
              </Stack>
            </AppCard>

            {/* Customer Booking Details Form */}
            {selectedSlot && (
              <AppCard p="lg" style={{ border: "2px solid var(--brand-green)" }}>
                <form onSubmit={handleBookingSubmit}>
                  <Stack gap="sm">
                    <Text size="xs" fw={700} tt="uppercase" c="codeva.6">
                      Langkah 3: Data Pemilik & Perangkat
                    </Text>
                    <Title order={4} size="h5" fw={700} c="var(--text-primary)">
                      Konfirmasi Reservasi ({selectedSlot.time} WIB)
                    </Title>

                    {bookingError && (
                      <Alert color="red" variant="light" icon={<AlertCircle size={16} />}>
                        {bookingError}
                      </Alert>
                    )}

                    <TextInput
                      label="Nama Lengkap"
                      placeholder="Contoh: Rian Pratama"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      required
                    />

                    <TextInput
                      label="Nomor WhatsApp / HP"
                      placeholder="Contoh: 0812-3456-7890"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      required
                    />

                    <TextInput
                      label="Email (Opsional)"
                      placeholder="nama@email.com"
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                    />

                    <TextInput
                      label="Merek & Tipe Laptop"
                      placeholder="Contoh: ASUS TUF Gaming F15 / MacBook Air M1"
                      value={deviceInfo}
                      onChange={(e) => setDeviceInfo(e.target.value)}
                    />

                    <Textarea
                      label="Gejala / Keluhan Perangkat"
                      placeholder="Contoh: Kipas bising dan laptop cepat panas saat dipakai render video"
                      rows={2}
                      value={reportedIssue}
                      onChange={(e) => setReportedIssue(e.target.value)}
                    />

                    <Button
                      type="submit"
                      color="codeva"
                      size="md"
                      fullWidth
                      loading={bookingSubmitting}
                      leftSection={<CheckCircle2 size={16} />}
                      mt="xs"
                    >
                      Konfirmasi Booking Sekarang
                    </Button>
                  </Stack>
                </form>
              </AppCard>
            )}
          </Stack>
        </Box>
      </SimpleGrid>

      {/* Booking Success Modal */}
      <Modal
        opened={!!bookingSuccess}
        onClose={() => setBookingSuccess(null)}
        title={
          <Group gap="xs">
            <CheckCircle2 size={20} style={{ color: "var(--brand-green)" }} />
            <Title order={4} size="h5" c="var(--text-primary)">
              Reservasi Berhasil Dibuat
            </Title>
          </Group>
        }
        centered
        radius="md"
        size="md"
      >
        {bookingSuccess && (
          <Stack gap="md">
            <Text size="sm" c="dimmed">
              Jadwal servis kamu telah tercatat. Silakan datang ke meja outlet sesuai jam kedatangan.
            </Text>

            <AppCard p="md" style={{ backgroundColor: "var(--surface-elevated)" }}>
              <Stack gap={8} style={{ fontSize: 13 }}>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Nomor Booking:
                  </Text>
                  <Text size="xs" fw={700} c="codeva.6" style={{ fontFamily: "monospace" }}>
                    {bookingSuccess.bookingNumber}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Layanan:
                  </Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    {bookingSuccess.serviceCategory}
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Tanggal & Jam:
                  </Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    {formatDateIndo(bookingSuccess.bookingDate)} • {bookingSuccess.startTime} – {bookingSuccess.endTime} WIB
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">
                    Nama Pelanggan:
                  </Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    {bookingSuccess.customerName}
                  </Text>
                </Group>
              </Stack>
            </AppCard>

            <Group justify="flex-end" gap="xs">
              <Button
                variant="subtle"
                color="gray"
                size="sm"
                onClick={() => setBookingSuccess(null)}
              >
                Tutup
              </Button>
              <Button
                component={Link}
                href="/"
                color="codeva"
                size="sm"
              >
                Kembali ke Beranda
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </PageContainer>
  );
}
