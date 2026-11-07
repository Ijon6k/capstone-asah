-- ==============================================================================
-- Codeva ServiceHub — Seed Data: Categories, Technicians, Schedules, FAQ & Settings
-- File: 004_seed_technicians_and_faq.sql
-- ==============================================================================

-- 1. Kategori Layanan Servis
INSERT INTO service_categories (id, code, name, description, duration_minutes, estimated_price_idr, is_active)
VALUES
    ('c1000000-0000-0000-0000-000000000001', 'DIAGNOSTIC', 'Diagnosa Meja & Konsultasi', 'Pemeriksaan menyeluruh gejala kerusakan unit di meja teknisi', 30, 0, TRUE),
    ('c1000000-0000-0000-0000-000000000002', 'CLEANING_THERMAL', 'Deep Cleaning & Thermal Paste', 'Pembersihan kipas pendingin, heatsink, dan penggantian pasta termal berkualitas', 60, 75000, TRUE),
    ('c1000000-0000-0000-0000-000000000003', 'OS_SOFTWARE', 'Instalasi OS & Software Driver', 'Instal ulang sistem operasi Windows/Linux resmi beserta paket driver teruji', 60, 100000, TRUE),
    ('c1000000-0000-0000-0000-000000000004', 'HARDWARE_REPAIR', 'Perbaikan Komponen / Motherboard', 'Pergantian panel LCD, baterai, keyboard, atau perbaikan sirkuit daya motherboard', 90, 150000, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 2. Data Teknisi Resmi
INSERT INTO technicians (id, full_name, email, phone, title, skills, is_active, max_daily_capacity)
VALUES
    ('e1000000-0000-0000-0000-000000000001', 'Ahmad Rizki', 'ahmad.rizki@codeva.local', '081234560001', 'Senior Hardware Technician', ARRAY['Motherboard', 'Display LCD', 'Power Circuit'], TRUE, 6),
    ('e1000000-0000-0000-0000-000000000002', 'Dian Pratama', 'dian.pratama@codeva.local', '081234560002', 'Maintenance & Diagnostics Specialist', ARRAY['Cooling System', 'Battery', 'Diagnostic'], TRUE, 7),
    ('e1000000-0000-0000-0000-000000000003', 'Fajar Ramadhan', 'fajar.ramadhan@codeva.local', '081234560003', 'Systems & OS Specialist', ARRAY['OS Installation', 'Driver Optimization', 'Data Recovery'], TRUE, 8)
ON CONFLICT (email) DO NOTHING;

-- 3. Jadwal Kerja Mingguan Teknisi
-- Ahmad Rizki: Senin (1) s/d Jumat (5), 09:00 - 17:00
INSERT INTO technician_schedules (technician_id, day_of_week, start_time, end_time, is_active)
VALUES
    ('e1000000-0000-0000-0000-000000000001', 1, '09:00', '17:00', TRUE),
    ('e1000000-0000-0000-0000-000000000001', 2, '09:00', '17:00', TRUE),
    ('e1000000-0000-0000-0000-000000000001', 3, '09:00', '17:00', TRUE),
    ('e1000000-0000-0000-0000-000000000001', 4, '09:00', '17:00', TRUE),
    ('e1000000-0000-0000-0000-000000000001', 5, '09:00', '17:00', TRUE),
-- Dian Pratama: Selasa (2) s/d Sabtu (6), 10:00 - 18:00
    ('e1000000-0000-0000-0000-000000000002', 2, '10:00', '18:00', TRUE),
    ('e1000000-0000-0000-0000-000000000002', 3, '10:00', '18:00', TRUE),
    ('e1000000-0000-0000-0000-000000000002', 4, '10:00', '18:00', TRUE),
    ('e1000000-0000-0000-0000-000000000002', 5, '10:00', '18:00', TRUE),
    ('e1000000-0000-0000-0000-000000000002', 6, '10:00', '18:00', TRUE),
-- Fajar Ramadhan: Senin (1) s/d Sabtu (6), 09:00 - 16:00
    ('e1000000-0000-0000-0000-000000000003', 1, '09:00', '16:00', TRUE),
    ('e1000000-0000-0000-0000-000000000003', 2, '09:00', '16:00', TRUE),
    ('e1000000-0000-0000-0000-000000000003', 3, '09:00', '16:00', TRUE),
    ('e1000000-0000-0000-0000-000000000003', 4, '09:00', '16:00', TRUE),
    ('e1000000-0000-0000-0000-000000000003', 5, '09:00', '16:00', TRUE),
    ('e1000000-0000-0000-0000-000000000003', 6, '10:00', '15:00', TRUE)
ON CONFLICT (technician_id, day_of_week) DO NOTHING;

-- 4. Jam Istirahat Harian
INSERT INTO technician_breaks (technician_id, day_of_week, start_time, end_time, label)
VALUES
    ('e1000000-0000-0000-0000-000000000001', 1, '12:00', '13:00', 'Istirahat & ISHOMA'),
    ('e1000000-0000-0000-0000-000000000001', 2, '12:00', '13:00', 'Istirahat & ISHOMA'),
    ('e1000000-0000-0000-0000-000000000001', 3, '12:00', '13:00', 'Istirahat & ISHOMA'),
    ('e1000000-0000-0000-0000-000000000001', 4, '12:00', '13:00', 'Istirahat & ISHOMA'),
    ('e1000000-0000-0000-0000-000000000001', 5, '11:30', '13:00', 'Sholat Jumat & Istirahat'),
    ('e1000000-0000-0000-0000-000000000002', 2, '13:00', '14:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000002', 3, '13:00', '14:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000002', 4, '13:00', '14:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000002', 5, '11:30', '13:00', 'Sholat Jumat & Istirahat'),
    ('e1000000-0000-0000-0000-000000000002', 6, '13:00', '14:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000003', 1, '12:00', '13:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000003', 2, '12:00', '13:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000003', 3, '12:00', '13:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000003', 4, '12:00', '13:00', 'Istirahat Siang'),
    ('e1000000-0000-0000-0000-000000000003', 5, '11:30', '13:00', 'Sholat Jumat & Istirahat'),
    ('e1000000-0000-0000-0000-000000000003', 6, '12:00', '13:00', 'Istirahat Siang')
ON CONFLICT DO NOTHING;

-- 5. Data FAQ Resmi
INSERT INTO faqs (category, question, answer, is_active, display_order)
VALUES
    ('Tarif & Biaya', 'Apakah ada biaya untuk pemeriksaan dan diagnosa awal laptop?', 'Pengecekan awal dan konsultasi kerusakan di meja servis outlet kami GRATIS jika kamu melanjutkan pengerjaan servis di Codeva. Jika kamu membatalkan perbaikan setelah dibongkar dan didiagnosa, hanya dikenakan biaya jasa diagnosa meja sebesar Rp35.000.', TRUE, 1),
    ('Tarif & Biaya', 'Berapa perkiraan tarif servis pembersihan debu & ganti thermal paste?', 'Biaya deep clean komprehensif, pembersihan fan kipas pendingin, dan penggantian pasta termal berkualitas standar lab adalah Rp75.000 flat untuk sebagian besar laptop standar.', TRUE, 2),
    ('Garansi', 'Berapa lama masa garansi servis yang diberikan oleh Codeva?', 'Setiap pengerjaan dilindungi garansi resmi tertulis: Garansi jasa servis selama 30 hari kalender, dan penggantian komponen/sparepart baru dilindungi garansi selama 90 hari.', TRUE, 3),
    ('Garansi', 'Bagaimana prosedur klaim jika unit rusak kembali?', 'Cukup bawa unit beserta nomor tanda terima servis (SRV-xxxx-xxxx) atau sebutkan nomor telepon kamu ke meja outlet. Laporan klaim garansi juga dapat diajukan secara online melalui menu Klaim Garansi & Keluhan pada portal kami.', TRUE, 4),
    ('Jadwal & Reservasi', 'Apakah saya harus membuat janji (booking) terlebih dahulu sebelum datang?', 'Kamu dapat langsung datang (walk-in) sesuai jam operasional outlet. Namun dengan melakukan booking online via menu Kalender Ketersediaan, kamu mendapatkan kepastian slot teknisi dan penanganan prioritas tanpa mengantre.', TRUE, 5),
    ('Jadwal & Reservasi', 'Kapan jam operasional outlet servis Codeva?', 'Outlet servis buka setiap hari Senin sampai Sabtu pukul 09.00 - 20.00 WIB, dan hari Minggu pukul 10.00 - 17.00 WIB.', TRUE, 6),
    ('Alur Servis', 'Berapa lama rata-rata waktu pengerjaan servis laptop?', 'Untuk pembersihan kipas dan instalasi ulang OS memakan waktu 1–2 jam (bisa ditunggu). Untuk penggantian layar LCD atau baterai umumnya 1–3 hari tergantung ketersediaan stok komponen.', TRUE, 7)
ON CONFLICT DO NOTHING;

-- 6. Pengaturan Operasional Bisnis
INSERT INTO business_settings (key, value, description)
VALUES
    ('timezone', '"Asia/Jakarta"', 'Zona waktu operasional bisnis'),
    ('slot_interval_minutes', '30', 'Interval pencarian dan pembuatan slot ketersediaan'),
    ('buffer_minutes', '15', 'Waktu jeda antar servis untuk persiapan teknisi'),
    ('max_booking_horizon_days', '30', 'Batas maksimal hari ke depan untuk reservasi online'),
    ('cancellation_cutoff_hours', '2', 'Batas waktu minimal sebelum jam servis untuk pembatalan mandiri')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
