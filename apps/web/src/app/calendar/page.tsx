"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from "@mantine/core";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
} from "lucide-react";
import {
  AppCard,
  LoadingState,
  PageContainer,
  PageHeader,
} from "@/components/ui";

interface CalendarDay {
  date: string;
  status: "available" | "limited" | "fully_booked" | "closed" | "past";
  activeTechnicians: number;
  bookedCount: number;
  dayOfWeek: number;
}

interface ScheduledBlock {
  startTime: string;
  endTime: string;
  technicianName: string;
  source: "booking" | "ticket";
}

interface AvailabilityData {
  date: string;
  dayOfWeek: number;
  isPast: boolean;
  isClosed: boolean;
  totalActiveTechnicians: number;
  operatingHours?: {
    isOpen: boolean;
    openTime: string | null;
    closeTime: string | null;
  };
  activeTechnicians?: Array<{ id: string; name: string }>;
  scheduledBlocks?: ScheduledBlock[];
  message?: string;
}

interface BookingResult {
  bookingNumber: string;
  ticketNumber?: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  serviceCategory: string;
  technicianName: string;
  customerName: string;
  customerPhone: string;
  status: string;
}

function getJakartaNowInfo(): { dateStr: string; year: number; month: number; minutesNow: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = get("day");
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  const minute = Number(get("minute"));
  return {
    dateStr: `${year}-${month.toString().padStart(2, "0")}-${day}`,
    year,
    month,
    minutesNow: hour * 60 + minute,
  };
}

function addDaysToDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offsetDays)).toISOString().slice(0, 10);
}

function formatDateIndo(dateStr: string): string {
  if (!dateStr) return "-";
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function timeStrToMinutes(t: string): number {
  const [h, m] = String(t || "00:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToTimeStr(min: number): string {
  const h = Math.floor(min / 60).toString().padStart(2, "0");
  const m = (min % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

export default function CalendarPage() {
  const jakartaNow = useMemo(() => getJakartaNowInfo(), []);
  const todayStr = jakartaNow.dateStr;

  const [currentYear, setCurrentYear] = useState<number>(jakartaNow.year);
  const [currentMonth, setCurrentMonth] = useState<number>(jakartaNow.month);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([]);
  const [calendarLoading, setCalendarLoading] = useState<boolean>(true);

  const [availability, setAvailability] = useState<AvailabilityData | null>(null);
  const [availLoading, setAvailLoading] = useState<boolean>(true);

  // 4 Input Form Ringkas (Tanggal ikut kalender)
  const [bookingTime, setBookingTime] = useState<string>("13:00");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [reportedIssue, setReportedIssue] = useState<string>("");

  const [bookingSubmitting, setBookingSubmitting] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<BookingResult | null>(null);

  const fetchCalendarOverview = async (yr: number, mo: number) => {
    setCalendarLoading(true);
    try {
      const res = await fetch(`/api/v1/availability/calendar?year=${yr}&month=${mo}`);
      if (res.ok) {
        const json = await res.json();
        setCalendarDays(json.data?.days || []);
      }
    } catch (err) {
      console.error("Gagal memuat kalender:", err);
    } finally {
      setCalendarLoading(false);
    }
  };

  const fetchDayAvailability = async (dateToFetch: string) => {
    setAvailLoading(true);
    setBookingError(null);
    try {
      const res = await fetch(`/api/v1/availability?date=${encodeURIComponent(dateToFetch)}`);
      if (res.ok) {
        const json = await res.json();
        setAvailability(json.data || null);
      } else {
        setAvailability(null);
      }
    } catch (err) {
      console.error("Gagal memuat jadwal:", err);
      setAvailability(null);
    } finally {
      setAvailLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendarOverview(currentYear, currentMonth);
  }, [currentYear, currentMonth]);

  useEffect(() => {
    fetchDayAvailability(selectedDate);
  }, [selectedDate]);

  // Opsi jam kedatangan 24 jam (10:00 - 21:30 WIB, step 30 menit)
  const timeOptions = useMemo(() => {
    const nowInfo = getJakartaNowInfo();
    const isSelectedToday = selectedDate === nowInfo.dateStr;
    const minValidToday = nowInfo.minutesNow + 30;
    const openMin = timeStrToMinutes(availability?.operatingHours?.openTime || "10:00");
    const closeMin = timeStrToMinutes(availability?.operatingHours?.closeTime || "22:00");
    const lastStart = Math.max(openMin, closeMin - 30);

    const opts: Array<{ value: string; label: string }> = [];
    for (let m = openMin; m <= lastStart; m += 30) {
      if (isSelectedToday && m <= minValidToday) continue;
      const t = minutesToTimeStr(m);
      opts.push({ value: t, label: `${t} WIB` });
    }
    return opts;
  }, [selectedDate, availability]);

  useEffect(() => {
    if (timeOptions.length > 0 && !timeOptions.some((o) => o.value === bookingTime)) {
      setBookingTime(timeOptions[0].value);
    }
  }, [timeOptions, bookingTime]);

  const handleShortcut = (offsetDays: number) => {
    const nextDate = addDaysToDateStr(todayStr, offsetDays);
    const [y, m] = nextDate.split("-").map(Number);
    setSelectedDate(nextDate);
    setCurrentYear(y);
    setCurrentMonth(m);
  };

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

  const overlappingBlocks = useMemo(() => {
    if (!bookingTime || !availability?.scheduledBlocks?.length) return [];
    const pickStart = timeStrToMinutes(bookingTime);
    const pickEnd = pickStart + 30;
    return availability.scheduledBlocks.filter((blk) => {
      const bStart = timeStrToMinutes(blk.startTime);
      let bEnd = timeStrToMinutes(blk.endTime);
      if (bEnd <= bStart) bEnd += 24 * 60;
      return pickStart < bEnd && pickEnd > bStart;
    });
  }, [bookingTime, availability]);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !bookingTime) return;
    setBookingSubmitting(true);
    setBookingError(null);

    try {
      const res = await fetch("/api/v1/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingDate: selectedDate,
          startTime: bookingTime,
          customerName,
          customerPhone,
          reportedIssue: reportedIssue || undefined,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setBookingSuccess(json.data);
        setReportedIssue("");
        fetchDayAvailability(selectedDate);
        fetchCalendarOverview(currentYear, currentMonth);
      } else {
        setBookingError(json.message || "Gagal menyimpan booking. Silakan pilih jam lain.");
      }
    } catch (err: any) {
      setBookingError(err.message || "Terjadi kendala jaringan saat mengirim booking.");
    } finally {
      setBookingSubmitting(false);
    }
  };

  const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

  const isClosed = Boolean(availability?.isClosed || availability?.isPast);
  const scheduledBlocks = availability?.scheduledBlocks || [];
  const activeTechCount = availability?.totalActiveTechnicians || 0;
  const formDisabled = isClosed || timeOptions.length === 0;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Jadwal & Booking"
        title="Booking Servis Laptop"
        description="Senin – Sabtu, 10:00 – 22:00 WIB (Minggu Tutup). Pilih tanggal di kalender untuk lihat jadwal yang sudah terisi."
      />

      <SimpleGrid cols={{ base: 1, md: 12 }} spacing="lg">
        {/* Kiri: Kalender Bulanan Fast-Scan */}
        <Box style={{ gridColumn: "span 7" }}>
          <AppCard p="lg">
            <Stack gap="md">
              <Group justify="space-between" align="center" wrap="wrap" gap="xs">
                <Group gap="xs">
                  <CalendarIcon size={18} style={{ color: "var(--brand-green)" }} />
                  <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                    {monthName}
                  </Title>
                  <Group gap={4} ml={4}>
                    <ActionIcon variant="subtle" color="gray" size="sm" onClick={handlePrevMonth} title="Bulan Sebelumnya">
                      <ChevronLeft size={16} />
                    </ActionIcon>
                    <ActionIcon variant="subtle" color="gray" size="sm" onClick={handleNextMonth} title="Bulan Berikutnya">
                      <ChevronRight size={16} />
                    </ActionIcon>
                  </Group>
                </Group>

                <Group gap={6}>
                  <Button
                    variant={selectedDate === todayStr ? "filled" : "light"}
                    color="codeva"
                    size="xs"
                    onClick={() => handleShortcut(0)}
                  >
                    Hari Ini
                  </Button>
                  <Button
                    variant={selectedDate === addDaysToDateStr(todayStr, 1) ? "filled" : "light"}
                    color="codeva"
                    size="xs"
                    onClick={() => handleShortcut(1)}
                  >
                    Besok
                  </Button>
                  <Button
                    variant={selectedDate === addDaysToDateStr(todayStr, 2) ? "filled" : "light"}
                    color="codeva"
                    size="xs"
                    onClick={() => handleShortcut(2)}
                  >
                    Lusa
                  </Button>
                </Group>
              </Group>

              {/* Header Hari */}
              <div className="grid grid-cols-7 gap-1 text-center font-medium text-xs text-gray-500 py-1 border-b border-gray-100">
                <span>Min</span>
                <span>Sen</span>
                <span>Sel</span>
                <span>Rab</span>
                <span>Kam</span>
                <span>Jum</span>
                <span>Sab</span>
              </div>

              {/* Grid Kalender */}
              {calendarLoading ? (
                <LoadingState message="Memuat kalender..." />
              ) : (
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarDays.length > 0 &&
                    Array.from({ length: calendarDays[0].dayOfWeek }).map((_, idx) => (
                      <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-md bg-transparent" />
                    ))}

                  {calendarDays.map((day) => {
                    const isSelected = day.date === selectedDate;
                    const dayNum = parseInt(day.date.split("-")[2], 10);
                    const isPast = day.status === "past";
                    const isClosedDay = day.status === "closed";
                    const isFull = day.status === "fully_booked";
                    const hasBusy = !isPast && !isClosedDay && day.bookedCount > 0;

                    let dotColor = "#10B981"; // kosong / tersedia penuh
                    if (hasBusy) dotColor = "#F59E0B"; // ada jadwal terisi
                    if (isFull) dotColor = "#EF4444"; // penuh
                    if (isClosedDay || isPast) dotColor = "#9CA3AF"; // tutup / lewat

                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={isPast || isClosedDay}
                        onClick={() => setSelectedDate(day.date)}
                        title={
                          isClosedDay
                            ? "Tutup"
                            : isPast
                            ? "Lewat"
                            : day.bookedCount > 0
                            ? `${day.bookedCount} jadwal terisi`
                            : "Kosong"
                        }
                        style={{
                          height: 62,
                          borderRadius: 8,
                          padding: "6px 4px",
                          border: isSelected
                            ? "2px solid var(--brand-green)"
                            : "1px solid var(--border-subtle)",
                          backgroundColor: isSelected
                            ? "var(--brand-green-tint)"
                            : isPast
                            ? "var(--surface-elevated)"
                            : isClosedDay
                            ? "var(--bg-subtle)"
                            : "var(--surface-card)",
                          cursor: isPast || isClosedDay ? "not-allowed" : "pointer",
                          opacity: isPast ? 0.45 : isClosedDay ? 0.6 : 1,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "space-between",
                          transition: "all 120ms ease",
                        }}
                      >
                        <Text
                          size="xs"
                          fw={isSelected ? 700 : 500}
                          c={isSelected ? "codeva.6" : "var(--text-primary)"}
                        >
                          {dayNum}
                        </Text>

                        {hasBusy && !isFull ? (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              lineHeight: 1,
                              color: "#B45309",
                              backgroundColor: "#FEF3C7",
                              padding: "2px 6px",
                              borderRadius: 999,
                            }}
                          >
                            {day.bookedCount}
                          </span>
                        ) : (
                          <div
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: "50%",
                              backgroundColor: dotColor,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Legend 1 Baris */}
              <Group gap="md" justify="center" pt="xs" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                <Group gap={5}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#10B981" }} />
                  <Text size="xs" c="dimmed">Kosong</Text>
                </Group>
                <Group gap={5}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#F59E0B", display: "inline-block" }} />
                  <Text size="xs" c="dimmed">Ada Jadwal Terisi</Text>
                </Group>
                <Group gap={5}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#EF4444" }} />
                  <Text size="xs" c="dimmed">Penuh</Text>
                </Group>
                <Group gap={5}>
                  <div style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#9CA3AF" }} />
                  <Text size="xs" c="dimmed">Tutup / Lewat</Text>
                </Group>
              </Group>
            </Stack>
          </AppCard>
        </Box>

        {/* Kanan: Jadwal Terisi & Form Ringkas */}
        <Box style={{ gridColumn: "span 5" }}>
          <Stack gap="md">
            {/* Panel Ringkas Jadwal Terisi */}
            <AppCard p="md">
              <Stack gap="xs">
                <Group justify="space-between" align="center">
                  <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                    {formatDateIndo(selectedDate)}
                  </Title>
                  <Badge color={isClosed ? "gray" : "codeva"} variant="light" size="xs">
                    {isClosed ? "Tutup" : `${activeTechCount} Teknisi`}
                  </Badge>
                </Group>

                {availLoading ? (
                  <LoadingState message="Cek jadwal..." />
                ) : isClosed ? (
                  <Text size="xs" c="dimmed">
                    {availability?.message || "Outlet tutup pada tanggal ini."}
                  </Text>
                ) : scheduledBlocks.length === 0 ? (
                  <Group
                    gap="xs"
                    px="sm"
                    py={8}
                    style={{
                      borderRadius: 8,
                      backgroundColor: "var(--brand-green-tint)",
                      border: "1px solid var(--brand-green)",
                    }}
                  >
                    <CheckCircle2 size={15} style={{ color: "var(--brand-green)", flexShrink: 0 }} />
                    <Text size="xs" fw={600} c="codeva.8">
                      Kosong — Semua jam 10:00 – 22:00 WIB tersedia
                    </Text>
                  </Group>
                ) : (
                  <Stack gap={6}>
                    <Text size="xs" fw={600} c="dimmed">
                      Jam sudah terisi (pilih jam lain jika ingin bebas):
                    </Text>
                    <Group gap={6} wrap="wrap">
                      {scheduledBlocks.map((blk, i) => (
                        <Badge
                          key={`${blk.startTime}-${blk.technicianName}-${i}`}
                          color="orange"
                          variant="light"
                          size="sm"
                          radius="sm"
                          leftSection={<Clock size={11} />}
                        >
                          {blk.startTime}–{blk.endTime} • {blk.technicianName}
                        </Badge>
                      ))}
                    </Group>
                  </Stack>
                )}
              </Stack>
            </AppCard>

            {/* Form Booking Ringkas */}
            <AppCard p="lg" style={{ border: "1.5px solid var(--brand-green)" }}>
              <form onSubmit={handleBookingSubmit}>
                <Stack gap="sm">
                  <Title order={4} size="h5" fw={700} c="var(--text-primary)">
                    Booking Kunjungan
                  </Title>

                  {bookingError && (
                    <Alert color="red" variant="light" icon={<AlertCircle size={16} />} py="xs">
                      {bookingError}
                    </Alert>
                  )}

                  <Select
                    label="Jam Datang (WIB)"
                    data={timeOptions}
                    value={timeOptions.some((o) => o.value === bookingTime) ? bookingTime : null}
                    onChange={(val) => val && setBookingTime(val)}
                    placeholder={isClosed ? "Outlet tutup" : timeOptions.length === 0 ? "Jam hari ini habis" : "Pilih jam"}
                    disabled={formDisabled}
                    searchable
                    required
                  />

                  {!formDisabled && overlappingBlocks.length > 0 && (
                    <Alert color="yellow" variant="light" icon={<Info size={15} />} py={6}>
                      <Text size="xs">
                        Jam <strong>{bookingTime}</strong> ada jadwal{" "}
                        {overlappingBlocks.map((b) => `${b.technicianName} (${b.startTime}–${b.endTime})`).join(", ")} —{" "}
                        {activeTechCount > overlappingBlocks.length
                          ? "teknisi lain masih tersedia."
                          : "penuh, pilih jam lain."}
                      </Text>
                    </Alert>
                  )}

                  <TextInput
                    label="Nama"
                    placeholder="Nama Anda"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.currentTarget.value)}
                    disabled={formDisabled}
                    required
                  />

                  <TextInput
                    label="No. WhatsApp"
                    placeholder="08xxxxxxxxxx"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.currentTarget.value)}
                    disabled={formDisabled}
                    required
                  />

                  <Textarea
                    label="Keluhan"
                    placeholder="Contoh: Ganti pasta, laptop panas, instal ulang"
                    rows={2}
                    value={reportedIssue}
                    onChange={(e) => setReportedIssue(e.currentTarget.value)}
                    disabled={formDisabled}
                    required
                  />

                  <Button
                    type="submit"
                    color="codeva"
                    size="md"
                    fullWidth
                    loading={bookingSubmitting}
                    disabled={formDisabled}
                    leftSection={<CheckCircle2 size={16} />}
                    mt={4}
                  >
                    Booking Sekarang
                  </Button>
                </Stack>
              </form>
            </AppCard>
          </Stack>
        </Box>
      </SimpleGrid>

      {/* Modal Konfirmasi Sukses */}
      <Modal
        opened={!!bookingSuccess}
        onClose={() => setBookingSuccess(null)}
        title={
          <Group gap="xs">
            <CheckCircle2 size={20} style={{ color: "var(--brand-green)" }} />
            <Title order={4} size="h5" c="var(--text-primary)">
              Booking Berhasil Dicatat
            </Title>
          </Group>
        }
        centered
        radius="md"
        size="md"
      >
        {bookingSuccess && (
          <Stack gap="md">
            <AppCard p="md" style={{ backgroundColor: "var(--surface-elevated)" }}>
              <Stack gap={8} style={{ fontSize: 13 }}>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">Nomor Booking:</Text>
                  <Text size="xs" fw={700} c="codeva.6" style={{ fontFamily: "monospace" }}>
                    {bookingSuccess.bookingNumber}
                  </Text>
                </Group>
                {bookingSuccess.ticketNumber && (
                  <Group justify="space-between">
                    <Text size="xs" c="dimmed">Kode Tiket:</Text>
                    <Text size="xs" fw={700} c="var(--text-primary)" style={{ fontFamily: "monospace" }}>
                      {bookingSuccess.ticketNumber}
                    </Text>
                  </Group>
                )}
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">Teknisi:</Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">{bookingSuccess.technicianName}</Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">Jadwal:</Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">
                    {formatDateIndo(bookingSuccess.bookingDate)} • {bookingSuccess.startTime} WIB
                  </Text>
                </Group>
                <Group justify="space-between">
                  <Text size="xs" c="dimmed">Nama:</Text>
                  <Text size="xs" fw={600} c="var(--text-primary)">{bookingSuccess.customerName}</Text>
                </Group>
              </Stack>
            </AppCard>

            <Group justify="flex-end" gap="xs">
              <Button variant="subtle" color="gray" size="sm" onClick={() => setBookingSuccess(null)}>
                Tutup
              </Button>
              <Button
                component={Link}
                href={`/tracking?sn=${encodeURIComponent(
                  bookingSuccess.ticketNumber || bookingSuccess.bookingNumber
                )}&p=${encodeURIComponent(bookingSuccess.customerPhone.replace(/\D/g, "").slice(-4))}`}
                variant="light"
                color="codeva"
                size="sm"
              >
                Lacak Status
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>
    </PageContainer>
  );
}
