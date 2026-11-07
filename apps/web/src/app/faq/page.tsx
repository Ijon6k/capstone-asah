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
  TextInput,
  Button,
  Accordion,
  Badge,
  Loader,
  ThemeIcon,
} from "@mantine/core";
import {
  Search,
  HelpCircle,
  Calendar,
  MessageSquare,
  ShieldCheck,
  CreditCard,
  Clock,
  Wrench,
  ArrowRight,
} from "lucide-react";
import {
  PageContainer,
  PageHeader,
  AppCard,
} from "@/components/ui";

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  display_order: number;
}

const STATIC_FALLBACK_FAQS: FaqItem[] = [
  {
    id: "f1",
    category: "Tarif & Biaya",
    question: "Apakah ada biaya untuk pemeriksaan dan diagnosa awal laptop?",
    answer:
      "Pemeriksaan awal di meja teknisi gratis jika kamu melanjutkan servis di Codeva. Jika kamu memutuskan membatalkan perbaikan setelah pembongkaran diagnosa selesai, hanya dikenakan biaya jasa diagnosa meja sebesar Rp35.000.",
    display_order: 1,
  },
  {
    id: "f2",
    category: "Tarif & Biaya",
    question: "Berapa perkiraan tarif servis pembersihan debu & ganti thermal paste?",
    answer:
      "Biaya deep cleaning kipas pendingin dan penggantian thermal paste kualitas standar laboratorium adalah Rp75.000 flat untuk laptop harian, dan Rp120.000 untuk laptop gaming (dual-fan / liquid metal).",
    display_order: 2,
  },
  {
    id: "f3",
    category: "Garansi",
    question: "Berapa lama masa garansi servis yang diberikan oleh Codeva?",
    answer:
      "Kami memberikan garansi jasa servis selama 30 hari kalender, dan garansi suku cadang baru (baterai, LCD, keyboard, SSD) selama 90 hari kalender sejak unit diserahkan kembali ke pelanggan.",
    display_order: 3,
  },
  {
    id: "f4",
    category: "Garansi",
    question: "Bagaimana prosedur klaim jika unit rusak kembali?",
    answer:
      "Cukup tunjukkan nomor tanda terima nota servis (SRV-xxxx-xxxx) atau nomor telepon terdaftar ke meja kasir outlet. Kamu juga dapat mengajukan laporan secara online melalui menu Klaim Garansi.",
    display_order: 4,
  },
  {
    id: "f5",
    category: "Jadwal & Reservasi",
    question: "Apakah harus booking terlebih dahulu sebelum datang ke outlet?",
    answer:
      "Kamu dapat langsung datang (walk-in) sesuai jam operasional. Namun dengan reservasi online via menu Booking Servis, slot teknisi langsung disiapkan sehingga kamu tidak perlu mengantre.",
    display_order: 5,
  },
  {
    id: "f6",
    category: "Jadwal & Reservasi",
    question: "Kapan jam operasional outlet servis Codeva?",
    answer:
      "Outlet buka setiap Senin sampai Sabtu pukul 09.00 - 20.00 WIB, dan hari Minggu pukul 10.00 - 17.00 WIB.",
    display_order: 6,
  },
  {
    id: "f7",
    category: "Alur Servis",
    question: "Berapa lama rata-rata waktu pengerjaan servis laptop?",
    answer:
      "Untuk deep cleaning dan instalasi software memakan waktu 1–2 jam (bisa ditunggu). Untuk penggantian layar LCD atau baterai membutuhkan 1–3 hari kerja tergantung ketersediaan stok komponen.",
    display_order: 7,
  },
];

export default function FaqPage() {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("Semua");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadFaqs() {
      try {
        const res = await fetch("/api/v1/faq");
        if (res.ok) {
          const json = await res.json();
          if (json.data?.faqs && json.data.faqs.length > 0) {
            setFaqs(json.data.faqs);
            setCategories(["Semua", ...(json.data.categories || [])]);
            return;
          }
        }
      } catch (err) {
        console.warn("Gagal memuat FAQ dari API, beralih ke fallback:", err);
      } finally {
        setLoading(false);
      }

      setFaqs(STATIC_FALLBACK_FAQS);
      setCategories(["Semua", "Tarif & Biaya", "Garansi", "Jadwal & Reservasi", "Alur Servis"]);
    }
    loadFaqs();
  }, []);

  const filteredFaqs = useMemo(() => {
    return faqs.filter((item) => {
      const matchCat =
        activeCategory === "Semua" || item.category === activeCategory;
      const matchQuery =
        !searchQuery.trim() ||
        item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.answer.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [faqs, activeCategory, searchQuery]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Pusat Informasi & FAQ"
        title="Pertanyaan yang Sering Diajukan"
        description="Temukan jawaban cepat seputar estimasi tarif perbaikan, ketentuan garansi resmi, jadwal kerja teknisi, dan alur pengerjaan unit di Codeva ServiceHub."
      />

      <Stack gap="xl">
        {/* Search & Category Filter */}
        <AppCard p="lg">
          <Stack gap="md">
            <TextInput
              placeholder="Cari pertanyaan, tarif, suku cadang, atau garansi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftSection={<Search size={16} />}
              size="md"
              radius="md"
              styles={{
                input: {
                  backgroundColor: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                },
              }}
            />

            <Group gap="xs" wrap="wrap">
              {categories.map((cat) => (
                <Button
                  key={cat}
                  variant={activeCategory === cat ? "filled" : "light"}
                  color="codeva"
                  size="xs"
                  radius="xl"
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </Button>
              ))}
            </Group>
          </Stack>
        </AppCard>

        {/* FAQ Accordion List */}
        {loading ? (
          <Box py="xl" style={{ textAlign: "center" }}>
            <Loader size="md" color="codeva" type="dots" />
            <Text size="xs" c="dimmed" mt="xs">
              Memuat basis pengetahuan...
            </Text>
          </Box>
        ) : filteredFaqs.length === 0 ? (
          <AppCard p="xl">
            <Stack align="center" gap="xs" style={{ textAlign: "center" }}>
              <HelpCircle size={36} style={{ color: "var(--text-muted)" }} />
              <Title order={3} size="h5" fw={700} c="var(--text-primary)">
                Tidak Ada Pertanyaan yang Cocok
              </Title>
              <Text size="xs" c="dimmed" style={{ maxWidth: 440 }}>
                Belum menemukan jawaban yang kamu cari? Tanyakan langsung ke asisten AI atau hubungi staf teknisi kami.
              </Text>
              <Button
                component={Link}
                href="/chat"
                color="codeva"
                size="xs"
                mt="sm"
                leftSection={<MessageSquare size={14} />}
              >
                Tanya Asisten AI
              </Button>
            </Stack>
          </AppCard>
        ) : (
          <AppCard p="md">
            <Accordion
              defaultValue={filteredFaqs[0]?.id}
              variant="separated"
              radius="md"
              styles={{
                item: {
                  backgroundColor: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                },
                control: {
                  padding: "16px",
                },
                content: {
                  padding: "0 16px 16px 16px",
                  color: "var(--text-secondary)",
                  fontSize: "14px",
                  lineHeight: 1.6,
                },
              }}
            >
              {filteredFaqs.map((faq) => (
                <Accordion.Item key={faq.id} value={faq.id}>
                  <Accordion.Control>
                    <Group gap="xs" align="center">
                      <Badge color="codeva" variant="light" size="xs">
                        {faq.category}
                      </Badge>
                      <Text fw={600} size="sm" c="var(--text-primary)">
                        {faq.question}
                      </Text>
                    </Group>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">{faq.answer}</Text>
                  </Accordion.Panel>
                </Accordion.Item>
              ))}
            </Accordion>
          </AppCard>
        )}

        {/* Cross Navigation Cards */}
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <AppCard interactive p="lg">
            <Link href="/calendar" style={{ textDecoration: "none" }}>
              <Group justify="space-between" align="flex-start">
                <Group gap="md">
                  <ThemeIcon color="codeva" variant="light" size="lg" radius="md">
                    <Calendar size={20} />
                  </ThemeIcon>
                  <Stack gap={2}>
                    <Title order={4} size="sm" fw={700} c="var(--text-primary)">
                      Cek Jadwal & Reservasi
                    </Title>
                    <Text size="xs" c="dimmed">
                      Lihat ketersediaan slot teknisi dan buat janji servis tanpa mengantre.
                    </Text>
                  </Stack>
                </Group>
                <ArrowRight size={16} style={{ color: "var(--brand-green)" }} />
              </Group>
            </Link>
          </AppCard>

          <AppCard interactive p="lg">
            <Link href="/chat" style={{ textDecoration: "none" }}>
              <Group justify="space-between" align="flex-start">
                <Group gap="md">
                  <ThemeIcon color="codeva" variant="light" size="lg" radius="md">
                    <MessageSquare size={20} />
                  </ThemeIcon>
                  <Stack gap={2}>
                    <Title order={4} size="sm" fw={700} c="var(--text-primary)">
                      Konsultasi dengan Asisten AI
                    </Title>
                    <Text size="xs" c="dimmed">
                      Tanyakan gejala kerusakan laptopmu atau terhubung ke staf admin outlet.
                    </Text>
                  </Stack>
                </Group>
                <ArrowRight size={16} style={{ color: "var(--brand-green)" }} />
              </Group>
            </Link>
          </AppCard>
        </SimpleGrid>
      </Stack>
    </PageContainer>
  );
}
