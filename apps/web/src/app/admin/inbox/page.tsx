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
  TextInput,
  Select,
  Button,
  ActionIcon,
  Badge,
  Tabs,
  Modal,
  Paper,
  Tooltip,
  Loader,
} from "@mantine/core";
import {
  MessageSquare,
  UserCheck,
  CheckCircle,
  LogOut,
  Send,
  RefreshCw,
  Clock,
  Phone,
  Calendar,
  Wrench,
  Plus,
  BarChart3,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { PageContainer, AppCard } from "@/components/ui";

export default function AdminInboxPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>("chats");

  // State Percakapan
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState("");
  const [loadingAction, setLoadingAction] = useState(false);

  // State Komplain
  const [complaints, setComplaints] = useState<any[]>([]);

  // State Bookings
  const [bookings, setBookings] = useState<any[]>([]);
  const [bookingFilterStatus, setBookingFilterStatus] = useState<string>("ALL");

  // State Teknisi
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [showAddTechModal, setShowAddTechModal] = useState(false);
  const [techName, setTechName] = useState("");
  const [techEmail, setTechEmail] = useState("");
  const [techPhone, setTechPhone] = useState("");
  const [techTitle, setTechTitle] = useState("Teknisi Servis");
  const [techSkills, setTechSkills] = useState("");
  const [techCapacity, setTechCapacity] = useState(6);
  const [techSubmitting, setTechSubmitting] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  // Polling chat masuk otomatis setiap 4 detik saat admin membuka tab live-chat
  useEffect(() => {
    if (activeTab !== "live-chat" || !currentUser) return;

    const interval = setInterval(() => {
      loadConversations();
      if (selectedConvId) {
        selectConversation(selectedConvId);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeTab, currentUser, selectedConvId]);

  async function checkAuth() {
    try {
      const res = await fetch("/api/v1/auth/admin/me");
      const data = await res.json();
      if (!res.ok || !data.success) {
        router.push("/admin/login");
      } else {
        setCurrentUser(data.data);
        loadConversations();
        loadComplaints();
        loadBookings();
        loadTechnicians();
      }
    } catch {
      router.push("/admin/login");
    }
  }

  async function loadConversations() {
    try {
      const res = await fetch("/api/v1/admin/conversations");
      const data = await res.json();
      if (res.ok && data.success) {
        setConversations(data.data);
        if (data.data.length > 0 && !selectedConvId) {
          selectConversation(data.data[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function selectConversation(id: string) {
    setSelectedConvId(id);
    try {
      const res = await fetch(`/api/v1/admin/conversations/${id}/messages`);
      const data = await res.json();
      if (res.ok && data.success) {
        setChatMessages(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function loadComplaints() {
    try {
      const res = await fetch("/api/v1/admin/complaints");
      const data = await res.json();
      if (res.ok && data.success) {
        setComplaints(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function loadBookings() {
    try {
      const res = await fetch("/api/v1/admin/bookings");
      const data = await res.json();
      if (res.ok && data.success) {
        setBookings(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function loadTechnicians() {
    try {
      const res = await fetch("/api/v1/technicians?active=false");
      const data = await res.json();
      if (res.ok && data.success) {
        setTechnicians(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleTakeover() {
    if (!selectedConvId) return;
    setLoadingAction(true);
    try {
      const res = await fetch(
        `/api/v1/admin/conversations/${selectedConvId}/takeover`,
        { method: "POST" }
      );
      if (res.ok) {
        await loadConversations();
        await selectConversation(selectedConvId);
      }
    } finally {
      setLoadingAction(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConvId || !replyText.trim()) return;

    setLoadingAction(true);
    try {
      const res = await fetch(
        `/api/v1/admin/conversations/${selectedConvId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: replyText.trim() }),
        }
      );
      if (res.ok) {
        setReplyText("");
        await selectConversation(selectedConvId);
        await loadConversations();
      }
    } finally {
      setLoadingAction(false);
    }
  }

  async function handleResolve() {
    if (!selectedConvId) return;
    setLoadingAction(true);
    try {
      const res = await fetch(
        `/api/v1/admin/conversations/${selectedConvId}/resolve`,
        { method: "POST" }
      );
      if (res.ok) {
        await loadConversations();
        await selectConversation(selectedConvId);
      }
    } finally {
      setLoadingAction(false);
    }
  }

  async function handleUpdateComplaintStatus(id: string, newStatus: string) {
    try {
      const res = await fetch(`/api/v1/admin/complaints/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        loadComplaints();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleUpdateBookingStatus(id: string, newStatus: string) {
    try {
      const res = await fetch(`/api/v1/admin/bookings/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        loadBookings();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleToggleTechActive(id: string, currentStatus: boolean) {
    try {
      const res = await fetch(`/api/v1/admin/technicians/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !currentStatus }),
      });
      if (res.ok) {
        loadTechnicians();
      }
    } catch (e) {
      console.error(e);
    }
  }

  async function handleCreateTechnician(e: React.FormEvent) {
    e.preventDefault();
    setTechSubmitting(true);
    try {
      const skillsArray = techSkills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/v1/admin/technicians", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: techName,
          email: techEmail,
          phone: techPhone,
          title: techTitle,
          skills: skillsArray,
          maxDailyCapacity: techCapacity,
          isActive: true,
        }),
      });

      if (res.ok) {
        setShowAddTechModal(false);
        setTechName("");
        setTechEmail("");
        setTechPhone("");
        setTechSkills("");
        loadTechnicians();
      } else {
        const json = await res.json();
        alert(json.message || "Gagal menambah teknisi.");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTechSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/v1/auth/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  const selectedConv = conversations.find((c) => c.id === selectedConvId);
  const waitingCount = conversations.filter((c) => c.state === "WAITING_AGENT").length;

  const filteredBookings = bookings.filter((b) => {
    if (bookingFilterStatus === "ALL") return true;
    return b.status === bookingFilterStatus;
  });

  return (
    <Box py="lg" style={{ minHeight: "calc(100vh - 8rem)" }}>
      <PageContainer size="xl">
        <Stack gap="lg">
          {/* Top Workbench Command Bar */}
          <AppCard p="md">
            <Group justify="space-between" align="center" wrap="wrap">
              <Group gap="sm">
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
                  CS
                </Box>
                <Stack gap={1}>
                  <Title order={2} size="h5" fw={700} c="var(--text-primary)">
                    Konsol Layanan & Dukungan Pelanggan
                  </Title>
                  <Text size="xs" c="dimmed">
                    Petugas: <strong>{currentUser?.fullName}</strong> ({currentUser?.role})
                  </Text>
                </Stack>
              </Group>

              <Group gap="xs">
                <Button
                  component={Link}
                  href="/admin/analytics"
                  variant="light"
                  color="codeva"
                  size="xs"
                  leftSection={<BarChart3 size={14} />}
                >
                  Owner Analytics
                </Button>
                <Tooltip label="Keluar dari Konsol" withArrow>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    size="md"
                    onClick={handleLogout}
                    aria-label="Logout"
                  >
                    <LogOut size={16} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Group>
          </AppCard>

          {/* Workbench Tabs */}
          <Tabs value={activeTab} onChange={(val) => val && setActiveTab(val)} color="codeva">
            <Tabs.List mb="md">
              <Tabs.Tab
                value="chats"
                leftSection={<MessageSquare size={14} />}
                rightSection={
                  waitingCount > 0 ? (
                    <Badge color="yellow" size="xs">
                      {waitingCount}
                    </Badge>
                  ) : null
                }
              >
                Percakapan ({conversations.length})
              </Tabs.Tab>
              <Tabs.Tab
                value="complaints"
                leftSection={<AlertCircle size={14} />}
                rightSection={
                  complaints.length > 0 ? (
                    <Badge color="gray" size="xs">
                      {complaints.length}
                    </Badge>
                  ) : null
                }
              >
                Keluhan ({complaints.length})
              </Tabs.Tab>
              <Tabs.Tab
                value="bookings"
                leftSection={<Calendar size={14} />}
                rightSection={
                  bookings.length > 0 ? (
                    <Badge color="gray" size="xs">
                      {bookings.length}
                    </Badge>
                  ) : null
                }
              >
                Reservasi Booking ({bookings.length})
              </Tabs.Tab>
              <Tabs.Tab
                value="technicians"
                leftSection={<Wrench size={14} />}
                rightSection={
                  technicians.length > 0 ? (
                    <Badge color="gray" size="xs">
                      {technicians.length}
                    </Badge>
                  ) : null
                }
              >
                Manajemen Teknisi ({technicians.length})
              </Tabs.Tab>
            </Tabs.List>

            {/* TAB 1: CHATS */}
            <Tabs.Panel value="chats">
              <SimpleGrid cols={{ base: 1, md: 12 }} spacing="md" style={{ minHeight: 520 }}>
                {/* Left: Conversation Queue (4 Cols) */}
                <Box style={{ gridColumn: "span 4" }}>
                  <AppCard p="sm" style={{ height: "100%", display: "flex", flexDirection: "column" }}>
                    <Group justify="space-between" mb="xs" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <Text size="xs" fw={700} c="var(--text-primary)">
                        Antrean Obrolan ({conversations.length})
                      </Text>
                      <ActionIcon variant="subtle" color="gray" size="xs" onClick={loadConversations} title="Segarkan">
                        <RefreshCw size={14} />
                      </ActionIcon>
                    </Group>

                    <Stack gap={6} style={{ flex: 1, overflowY: "auto", maxHeight: 460 }}>
                      {conversations.length === 0 ? (
                        <Text size="xs" c="dimmed" p="md" style={{ textAlign: "center" }}>
                          Belum ada obrolan aktif
                        </Text>
                      ) : (
                        conversations.map((c) => {
                          const isSelected = c.id === selectedConvId;
                          const isWaiting = c.state === "WAITING_AGENT";
                          const isAgent = c.state === "AGENT_ACTIVE";

                          return (
                            <Box
                              key={c.id}
                              onClick={() => selectConversation(c.id)}
                              p="xs"
                              style={{
                                borderRadius: 6,
                                cursor: "pointer",
                                backgroundColor: isSelected
                                  ? "var(--brand-green-tint)"
                                  : "transparent",
                                border: isSelected
                                  ? "1px solid var(--brand-green)"
                                  : "1px solid transparent",
                                transition: "all 120ms ease",
                              }}
                            >
                              <Group justify="space-between" align="flex-start" gap="xs">
                                <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                                  <Group gap={6}>
                                    <Box
                                      style={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: "50%",
                                        backgroundColor: isWaiting
                                          ? "#F59E0B"
                                          : isAgent
                                          ? "#10B981"
                                          : "var(--text-muted)",
                                      }}
                                    />
                                    <Text size="xs" fw={700} c="var(--text-primary)" truncate>
                                      {c.externalUserId}
                                    </Text>
                                  </Group>
                                  <Text size="xs" c="dimmed" truncate>
                                    {c.lastMessage || "Belum ada pesan"}
                                  </Text>
                                </Stack>

                                <Badge
                                  color={isWaiting ? "yellow" : isAgent ? "codeva" : "gray"}
                                  size="xs"
                                  variant="light"
                                >
                                  {c.state}
                                </Badge>
                              </Group>
                            </Box>
                          );
                        })
                      )}
                    </Stack>
                  </AppCard>
                </Box>

                {/* Right: Active Chat Window (8 Cols) */}
                <Box style={{ gridColumn: "span 8" }}>
                  <AppCard p="sm" style={{ height: "100%", display: "flex", flexDirection: "column" }}>
                    {selectedConv ? (
                      <>
                        <Group justify="space-between" pb="xs" mb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                          <Group gap="xs">
                            <Text size="xs" fw={700} c="var(--text-primary)">
                              Sesi: {selectedConv.externalUserId}
                            </Text>
                            <Badge color="gray" size="xs">
                              {selectedConv.state}
                            </Badge>
                          </Group>

                          <Group gap="xs">
                            {selectedConv.state !== "AGENT_ACTIVE" && (
                              <Button
                                color="yellow"
                                size="xs"
                                onClick={handleTakeover}
                                loading={loadingAction}
                                leftSection={<UserCheck size={14} />}
                              >
                                Ambil Alih Obrolan
                              </Button>
                            )}
                            {selectedConv.state === "AGENT_ACTIVE" && (
                              <Button
                                variant="default"
                                size="xs"
                                onClick={handleResolve}
                                loading={loadingAction}
                                leftSection={<CheckCircle size={14} />}
                              >
                                Selesaikan (Kembalikan ke AI)
                              </Button>
                            )}
                          </Group>
                        </Group>

                        {/* Messages view */}
                        <Box
                          style={{
                            flex: 1,
                            overflowY: "auto",
                            padding: "8px",
                            display: "flex",
                            flexDirection: "column",
                            gap: 12,
                            maxHeight: 380,
                            backgroundColor: "var(--surface-elevated)",
                            borderRadius: 6,
                          }}
                        >
                          {chatMessages.map((m) => {
                            const isCust = m.senderType === "CUSTOMER";
                            const isSys = m.senderType === "SYSTEM";

                            if (isSys) {
                              return (
                                <Text key={m.id} size="xs" c="dimmed" style={{ textAlign: "center" }}>
                                  {m.content}
                                </Text>
                              );
                            }

                            return (
                              <Box
                                key={m.id}
                                style={{
                                  alignSelf: isCust ? "flex-start" : "flex-end",
                                  maxWidth: "75%",
                                }}
                              >
                                <Text size="xs" c="dimmed" mb={2}>
                                  {isCust ? "Pelanggan" : m.senderType === "AGENT" ? "Staf (Kamu)" : "Asisten AI"}
                                </Text>
                                <Paper
                                  p="xs"
                                  radius="md"
                                  withBorder={isCust}
                                  style={{
                                    backgroundColor: isCust
                                      ? "var(--surface-card)"
                                      : m.senderType === "AGENT"
                                      ? "var(--brand-green)"
                                      : "var(--surface-card)",
                                    color: m.senderType === "AGENT" ? "#FFFFFF" : "var(--text-primary)",
                                    fontSize: "13px",
                                    lineHeight: 1.5,
                                  }}
                                >
                                  {m.content}
                                </Paper>
                              </Box>
                            );
                          })}
                        </Box>

                        {/* Reply Form */}
                        <form onSubmit={handleSendReply} style={{ marginTop: 12 }}>
                          <Group gap="xs">
                            <TextInput
                              placeholder={
                                selectedConv.state === "AGENT_ACTIVE"
                                  ? "Ketik balasan resmi untuk pelanggan..."
                                  : "Klik 'Ambil Alih Obrolan' terlebih dahulu untuk mengetik pesan"
                              }
                              disabled={selectedConv.state !== "AGENT_ACTIVE" || loadingAction}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              style={{ flex: 1 }}
                              size="sm"
                            />
                            <Button
                              type="submit"
                              color="codeva"
                              size="sm"
                              disabled={selectedConv.state !== "AGENT_ACTIVE" || !replyText.trim() || loadingAction}
                              leftSection={<Send size={14} />}
                            >
                              Kirim
                            </Button>
                          </Group>
                        </form>
                      </>
                    ) : (
                      <Box py="xl" style={{ textAlign: "center" }}>
                        <Text size="xs" c="dimmed">
                          Pilih salah satu percakapan di kolom kiri untuk melihat pesan
                        </Text>
                      </Box>
                    )}
                  </AppCard>
                </Box>
              </SimpleGrid>
            </Tabs.Panel>

            {/* TAB 2: COMPLAINTS */}
            <Tabs.Panel value="complaints">
              <AppCard p="lg">
                <Group justify="space-between" mb="md" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <Text size="sm" fw={700} c="var(--text-primary)">
                    Daftar Tiket Keluhan Pelanggan ({complaints.length})
                  </Text>
                  <ActionIcon variant="subtle" color="gray" size="sm" onClick={loadComplaints} title="Segarkan">
                    <RefreshCw size={14} />
                  </ActionIcon>
                </Group>

                <Stack gap="md">
                  {complaints.length === 0 ? (
                    <Text size="xs" c="dimmed" p="xl" style={{ textAlign: "center" }}>
                      Belum ada tiket keluhan masuk
                    </Text>
                  ) : (
                    complaints.map((c) => (
                      <Paper
                        key={c.id}
                        withBorder
                        p="md"
                        radius="md"
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <Group justify="space-between" align="flex-start" wrap="wrap" mb="xs">
                          <Group gap="xs">
                            <Text size="sm" fw={800} c="codeva.6" style={{ fontFamily: "monospace" }}>
                              {c.ticketNumber}
                            </Text>
                            <Text size="xs" fw={600} c="var(--text-primary)">
                              {c.customerName}
                            </Text>
                            <Text size="xs" c="dimmed">
                              ({c.customerPhone})
                            </Text>
                            {c.serviceNumber && (
                              <Badge color="gray" size="xs">
                                Nota: {c.serviceNumber}
                              </Badge>
                            )}
                          </Group>

                          <Group gap="xs">
                            <Text size="xs" c="dimmed">
                              Status Tiket:
                            </Text>
                            <Select
                              value={c.status}
                              onChange={(val) => val && handleUpdateComplaintStatus(c.id, val)}
                              size="xs"
                              data={[
                                { value: "SUBMITTED", label: "Diajukan" },
                                { value: "IN_REVIEW", label: "Sedang Ditinjau" },
                                { value: "FOLLOWED_UP", label: "Ditindaklanjuti" },
                                { value: "RESOLVED", label: "Selesai / Solutif" },
                                { value: "CLOSED", label: "Ditutup" },
                              ]}
                            />
                          </Group>
                        </Group>

                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs" mb="xs">
                          <Text size="xs" c="dimmed">
                            Kategori: <strong style={{ color: "var(--text-primary)" }}>{c.category}</strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Waktu Lapor: {new Date(c.createdAt).toLocaleString("id-ID")}
                          </Text>
                        </SimpleGrid>

                        <Paper p="xs" radius="sm" style={{ backgroundColor: "var(--surface-card)" }}>
                          <Text size="xs" c="dimmed" fw={600} mb={2}>
                            Rincian Keluhan:
                          </Text>
                          <Text size="xs" c="var(--text-primary)" lh={1.5}>
                            {c.description}
                          </Text>
                        </Paper>
                      </Paper>
                    ))
                  )}
                </Stack>
              </AppCard>
            </Tabs.Panel>

            {/* TAB 3: BOOKINGS */}
            <Tabs.Panel value="bookings">
              <AppCard p="lg">
                <Group justify="space-between" mb="md" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <Group gap="md">
                    <Text size="sm" fw={700} c="var(--text-primary)">
                      Daftar Reservasi Booking Servis ({filteredBookings.length})
                    </Text>
                    <Select
                      size="xs"
                      value={bookingFilterStatus}
                      onChange={(val) => val && setBookingFilterStatus(val)}
                      data={[
                        { value: "ALL", label: "Semua Status" },
                        { value: "CONFIRMED", label: "CONFIRMED (Terkonfirmasi)" },
                        { value: "IN_PROGRESS", label: "IN_PROGRESS (Dikerjakan)" },
                        { value: "COMPLETED", label: "COMPLETED (Selesai)" },
                        { value: "CANCELLED", label: "CANCELLED (Dibatalkan)" },
                      ]}
                    />
                  </Group>
                  <ActionIcon variant="subtle" color="gray" size="sm" onClick={loadBookings} title="Segarkan">
                    <RefreshCw size={14} />
                  </ActionIcon>
                </Group>

                <Stack gap="md">
                  {filteredBookings.length === 0 ? (
                    <Text size="xs" c="dimmed" p="xl" style={{ textAlign: "center" }}>
                      Belum ada data reservasi booking yang sesuai
                    </Text>
                  ) : (
                    filteredBookings.map((b) => (
                      <Paper
                        key={b.id}
                        withBorder
                        p="md"
                        radius="md"
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <Group justify="space-between" align="flex-start" wrap="wrap" mb="xs">
                          <Group gap="xs">
                            <Text size="sm" fw={800} c="codeva.6" style={{ fontFamily: "monospace" }}>
                              {b.booking_number}
                            </Text>
                            <Text size="xs" fw={600} c="var(--text-primary)">
                              {b.customer_name}
                            </Text>
                            <Text size="xs" c="dimmed">
                              ({b.customer_phone})
                            </Text>
                          </Group>

                          <Group gap="xs">
                            <Text size="xs" c="dimmed">
                              Status:
                            </Text>
                            <Select
                              value={b.status}
                              onChange={(val) => val && handleUpdateBookingStatus(b.id, val)}
                              size="xs"
                              data={[
                                { value: "PENDING", label: "Pending" },
                                { value: "CONFIRMED", label: "Confirmed" },
                                { value: "IN_PROGRESS", label: "In Progress" },
                                { value: "COMPLETED", label: "Completed" },
                                { value: "CANCELLED", label: "Cancelled" },
                              ]}
                            />
                          </Group>
                        </Group>

                        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                          <Text size="xs" c="dimmed">
                            Jadwal:{" "}
                            <strong style={{ color: "var(--text-primary)" }}>
                              {b.booking_date} ({b.start_time} - {b.end_time} WIB)
                            </strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Layanan: <strong style={{ color: "var(--text-primary)" }}>{b.service_name}</strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Teknisi: <strong style={{ color: "var(--brand-green)" }}>{b.technician_name}</strong>
                          </Text>
                        </SimpleGrid>

                        {b.reported_issue && (
                          <Paper p="xs" radius="sm" mt="xs" style={{ backgroundColor: "var(--surface-card)" }}>
                            <Text size="xs" c="dimmed">
                              Gejala: <span style={{ color: "var(--text-primary)" }}>{b.reported_issue}</span>
                            </Text>
                          </Paper>
                        )}
                      </Paper>
                    ))
                  )}
                </Stack>
              </AppCard>
            </Tabs.Panel>

            {/* TAB 4: TECHNICIANS */}
            <Tabs.Panel value="technicians">
              <AppCard p="lg">
                <Group justify="space-between" mb="md" pb="xs" style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <Text size="sm" fw={700} c="var(--text-primary)">
                    Daftar Teknisi Servis Aktif ({technicians.length})
                  </Text>
                  <Group gap="xs">
                    <Button
                      color="codeva"
                      size="xs"
                      onClick={() => setShowAddTechModal(true)}
                      leftSection={<Plus size={14} />}
                    >
                      Tambah Teknisi
                    </Button>
                    <ActionIcon variant="subtle" color="gray" size="sm" onClick={loadTechnicians} title="Segarkan">
                      <RefreshCw size={14} />
                    </ActionIcon>
                  </Group>
                </Group>

                <Stack gap="md">
                  {technicians.length === 0 ? (
                    <Text size="xs" c="dimmed" p="xl" style={{ textAlign: "center" }}>
                      Belum ada teknisi terdaftar
                    </Text>
                  ) : (
                    technicians.map((t) => (
                      <Paper
                        key={t.id}
                        withBorder
                        p="md"
                        radius="md"
                        style={{ backgroundColor: "var(--surface-elevated)" }}
                      >
                        <Group justify="space-between" align="flex-start" wrap="wrap" mb="xs">
                          <Group gap="xs">
                            <Text size="sm" fw={700} c="var(--text-primary)">
                              {t.full_name}
                            </Text>
                            <Badge color="codeva" variant="light" size="xs">
                              {t.title}
                            </Badge>
                          </Group>

                          <Group gap="xs">
                            <Badge color={t.is_active ? "codeva" : "red"} size="xs">
                              {t.is_active ? "Aktif Bertugas" : "Nonaktif"}
                            </Badge>
                            <Button
                              variant="default"
                              size="compact-xs"
                              onClick={() => handleToggleTechActive(t.id, t.is_active)}
                            >
                              {t.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                          </Group>
                        </Group>

                        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs" mb="xs">
                          <Text size="xs" c="dimmed">
                            Email: <strong style={{ color: "var(--text-primary)" }}>{t.email}</strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Telepon: <strong style={{ color: "var(--text-primary)" }}>{t.phone}</strong>
                          </Text>
                          <Text size="xs" c="dimmed">
                            Kapasitas:{" "}
                            <strong style={{ color: "var(--text-primary)" }}>{t.max_daily_capacity} slot/hari</strong>
                          </Text>
                        </SimpleGrid>

                        <Group gap={6}>
                          <Text size="xs" c="dimmed">
                            Keahlian:
                          </Text>
                          {t.skills && t.skills.length > 0 ? (
                            t.skills.map((skill: string, idx: number) => (
                              <Badge key={idx} color="gray" variant="outline" size="xs">
                                {skill}
                              </Badge>
                            ))
                          ) : (
                            <Text size="xs" c="dimmed">
                              Servis Umum
                            </Text>
                          )}
                        </Group>
                      </Paper>
                    ))
                  )}
                </Stack>
              </AppCard>
            </Tabs.Panel>
          </Tabs>
        </Stack>

        {/* Modal Tambah Teknisi */}
        <Modal
          opened={showAddTechModal}
          onClose={() => setShowAddTechModal(false)}
          title={
            <Title order={4} size="h5" c="var(--text-primary)">
              Tambah Teknisi Baru
            </Title>
          }
          centered
          radius="md"
        >
          <form onSubmit={handleCreateTechnician}>
            <Stack gap="sm">
              <TextInput
                label="Nama Lengkap"
                placeholder="Contoh: Rian Anggara"
                required
                value={techName}
                onChange={(e) => setTechName(e.target.value)}
              />

              <SimpleGrid cols={2} spacing="sm">
                <TextInput
                  label="Email"
                  type="email"
                  placeholder="rian@codeva.local"
                  required
                  value={techEmail}
                  onChange={(e) => setTechEmail(e.target.value)}
                />
                <TextInput
                  label="Telepon"
                  placeholder="081234560099"
                  required
                  value={techPhone}
                  onChange={(e) => setTechPhone(e.target.value)}
                />
              </SimpleGrid>

              <SimpleGrid cols={2} spacing="sm">
                <TextInput
                  label="Jabatan / Spesialisasi"
                  placeholder="Junior Hardware Tech"
                  value={techTitle}
                  onChange={(e) => setTechTitle(e.target.value)}
                />
                <TextInput
                  label="Kapasitas Slot/Hari"
                  type="number"
                  min={1}
                  max={20}
                  value={techCapacity}
                  onChange={(e) => setTechCapacity(Number(e.target.value))}
                />
              </SimpleGrid>

              <TextInput
                label="Keahlian (pisahkan dengan koma)"
                placeholder="LCD, Baterai, Motherboard, Cleaning"
                value={techSkills}
                onChange={(e) => setTechSkills(e.target.value)}
              />

              <Group justify="flex-end" mt="md">
                <Button variant="default" size="sm" onClick={() => setShowAddTechModal(false)}>
                  Batal
                </Button>
                <Button type="submit" color="codeva" size="sm" loading={techSubmitting}>
                  Simpan Teknisi
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal>
      </PageContainer>
    </Box>
  );
}
