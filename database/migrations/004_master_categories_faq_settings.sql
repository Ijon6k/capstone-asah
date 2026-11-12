-- ==============================================================================
-- Codeva ServiceHub — Master Reference Data (Kategori Servis, FAQ & Settings)
-- File: 004_master_categories_faq_settings.sql
-- Production-safe: Hanya berisi konfigurasi layanan & FAQ resmi, tanpa dummy data.
-- ==============================================================================

-- 1. Kategori Layanan Servis
INSERT INTO service_categories (id, code, name, description, duration_minutes, estimated_price_idr, is_active)
VALUES
    ('c1000000-0000-0000-0000-000000000001', 'DIAGNOSTIC', 'Diagnosa Meja & Konsultasi', 'Pemeriksaan menyeluruh gejala kerusakan unit di meja teknisi', 30, 0, TRUE),
    ('c1000000-0000-0000-0000-000000000002', 'CLEANING_THERMAL', 'Deep Cleaning & Thermal Paste', 'Pembersihan kipas pendingin, heatsink, dan penggantian pasta termal berkualitas', 60, 75000, TRUE),
    ('c1000000-0000-0000-0000-000000000003', 'OS_SOFTWARE', 'Instalasi OS & Software Driver', 'Instal ulang sistem operasi Windows/Linux resmi beserta paket driver teruji', 60, 100000, TRUE),
    ('c1000000-0000-0000-0000-000000000004', 'HARDWARE_REPAIR', 'Perbaikan Komponen / Motherboard', 'Pergantian panel LCD, baterai, keyboard, atau perbaikan sirkuit daya motherboard', 90, 150000, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. Data FAQ Resmi
INSERT INTO faqs (category, question, answer, is_active, display_order)
VALUES
    ('Tarif & Biaya', 'Apakah ada biaya untuk pemeriksaan dan diagnosa awal laptop?', 'Pengecekan awal dan konsultasi kerusakan di meja servis outlet kami GRATIS jika kamu melanjutkan pengerjaan servis di Codeva. Jika kamu membatalkan perbaikan setelah dibongkar dan didiagnosa, hanya dikenakan biaya jasa diagnosa meja sebesar Rp35.000.', TRUE, 1),
    ('Tarif & Biaya', 'Berapa perkiraan tarif servis pembersihan debu & ganti thermal paste?', 'Biaya deep clean komprehensif, pembersihan fan kipas pendingin, dan penggantian pasta termal berkualitas adalah Rp75.000 flat untuk sebagian besar laptop standar.', TRUE, 2),
    ('Garansi', 'Berapa lama masa garansi servis yang diberikan oleh Codeva?', 'Setiap pengerjaan dilindungi garansi resmi tertulis: Garansi jasa servis selama 30 hari kalender, dan penggantian komponen/sparepart baru dilindungi garansi selama 90 hari.', TRUE, 3),
    ('Garansi', 'Bagaimana prosedur klaim jika unit rusak kembali?', 'Cukup bawa unit beserta nomor tiket servis (TKT-XXXXXX) atau sebutkan nomor telepon kamu ke meja outlet. Laporan klaim garansi juga dapat diajukan secara online melalui menu Klaim Garansi & Keluhan pada portal kami.', TRUE, 4),
    ('Jadwal & Reservasi', 'Apakah saya harus membuat janji (booking) terlebih dahulu sebelum datang?', 'Kamu dapat langsung datang (walk-in) sesuai jam operasional outlet. Namun dengan melakukan booking online via menu Booking Servis, kamu mendapatkan kepastian slot teknisi dan penanganan prioritas tanpa mengantre.', TRUE, 5),
    ('Jadwal & Reservasi', 'Kapan jam operasional outlet servis Codeva?', 'Outlet servis buka setiap hari Senin sampai Sabtu pukul 10.00 - 22.00 WIB, dan tutup pada hari Minggu.', TRUE, 6),
    ('Alur Servis', 'Berapa lama rata-rata waktu pengerjaan servis laptop?', 'Untuk pembersihan kipas dan instalasi ulang OS memakan waktu 1–2 jam (bisa ditunggu). Untuk penggantian layar LCD atau baterai umumnya 1–3 hari tergantung ketersediaan stok komponen.', TRUE, 7)
ON CONFLICT DO NOTHING;

-- 3. Pengaturan Operasional Bisnis
INSERT INTO business_settings (key, value, description)
VALUES
    ('timezone', '"Asia/Jakarta"', 'Zona waktu operasional bisnis'),
    ('slot_interval_minutes', '30', 'Interval pencarian dan pembuatan slot ketersediaan'),
    ('buffer_minutes', '15', 'Waktu jeda antar servis untuk persiapan teknisi'),
    ('max_booking_horizon_days', '30', 'Batas maksimal hari ke depan untuk reservasi online'),
    ('cancellation_cutoff_hours', '2', 'Batas waktu minimal sebelum jam servis untuk pembatalan mandiri')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

