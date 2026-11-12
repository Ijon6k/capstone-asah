-- ==============================================================================
-- Codeva ServiceHub & Codeva Tech — On-Demand Demo Seed Data
-- Jalankan hanya untuk kebutuhan DEMO / PENGUJIAN LOKAL:
--   ./scripts/seed-demo.sh
-- Idempoten: aman dijalankan berulang kali tanpa menduplikasi data.
-- ==============================================================================

-- 1. Teknisi Contoh Codeva (7 Teknisi + Jadwal Senin-Sabtu 10:00-22:00 WIB)
INSERT INTO technicians (full_name, email, phone, title, max_daily_capacity, is_active)
VALUES
    ('Vian', 'vian@codeva.id', '085183519401', 'Senior Hardware Specialist', 5, TRUE),
    ('Sandy', 'sandy@codeva.id', '085183519402', 'Laptop & Motherboard Technician', 4, TRUE),
    ('Bang aby', 'aby@codeva.id', '085183519403', 'Lead Technician', 4, TRUE),
    ('Om tony', 'tony@codeva.id', '085183519404', 'Thermal & Cooling Specialist', 6, TRUE),
    ('Ferdy', 'ferdy@codeva.id', '085183519405', 'Diagnostic & Software Technician', 5, TRUE),
    ('Zacky', 'zacky@codeva.id', '085183519406', 'General Repair Technician', 4, TRUE),
    ('Rae', 'rae@codeva.id', '085183519407', 'Maintenance & Cleaning Specialist', 6, TRUE)
ON CONFLICT (email) DO NOTHING;

INSERT INTO technician_schedules (technician_id, day_of_week, start_time, end_time, is_active)
SELECT t.id, d.day, '10:00:00'::time, '22:00:00'::time, TRUE
FROM technicians t
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6)) AS d(day)
WHERE t.is_active = TRUE
  AND NOT EXISTS (
      SELECT 1 FROM technician_schedules ts
      WHERE ts.technician_id = t.id AND ts.day_of_week = d.day
  )
ON CONFLICT (technician_id, day_of_week) DO NOTHING;

-- 2. Katalog Produk & Jasa Contoh untuk Dashboard Toko / POS
INSERT INTO products (name, sku, category, price, stock, status)
SELECT v.name, v.sku, v.category, v.price, v.stock, v.status
FROM (VALUES
    ('Thermalright TF-8 (Starter)', 'THM-TF8-STR', 'Thermal Paste', 270000, 15, 'active'),
    ('Thermalright TF-8 (The Next)', 'THM-TF8-NXT', 'Thermal Paste', 330000, 12, 'active'),
    ('Thermalright TF-8 (Performance)', 'THM-TF8-PRF', 'Thermal Paste', 380000, 8, 'active'),
    ('Arctic MX-4 (Starter)', 'ARC-MX4-STR', 'Thermal Paste', 180000, 20, 'active'),
    ('Arctic MX-4 (Performance)', 'ARC-MX4-PRF', 'Thermal Paste', 280000, 14, 'active'),
    ('Arctic MX-6 (Performance)', 'ARC-MX6-PRF', 'Thermal Paste', 300000, 10, 'active'),
    ('Honeywell PTM7950 (Performance)', 'HNW-7950-PRF', 'Thermal Pad/Paste', 420000, 6, 'active'),
    ('Grizzly Kryonaut (Performance)', 'GRZ-KRY-PRF', 'Thermal Paste', 400000, 5, 'active'),
    ('Noctua NT-H1 (The Next)', 'NCT-H1-NXT', 'Thermal Paste', 280000, 9, 'active'),
    ('SSD NVMe 512GB Kingston NV2', 'SSD-NV2-512', 'Storage', 550000, 7, 'active'),
    ('RAM DDR4 8GB 3200MHz Sodimm', 'RAM-D4-8GB', 'Memory', 320000, 10, 'active'),
    ('Jasa Deep Cleaning & Repasta Laptop Standar', 'SRV-CLN-STD', 'Service', 150000, 999, 'active'),
    ('Jasa Pasang SSD & Install Ulang Windows OS', 'SRV-OS-SSD', 'Service', 150000, 999, 'active')
) AS v(name, sku, category, price, stock, status)
WHERE NOT EXISTS (
    SELECT 1 FROM products p WHERE p.sku = v.sku
);

-- 3. Tiket Servis Contoh Berformat Resmi CodevaDashboard (TKT-XXXXXX)
INSERT INTO service_tickets (
    id, ticket_number, guest_name, guest_phone, device_model, activity_name,
    service_type, location, technician_name, technician_id, estimated_total, notes, status, scheduled_at, created_at
)
SELECT
    v.id::uuid,
    v.ticket_number,
    v.guest_name,
    v.guest_phone,
    v.device_model,
    v.activity_name,
    v.service_type,
    v.location,
    v.technician_name,
    (SELECT id FROM technicians WHERE LOWER(full_name) = LOWER(v.technician_name) LIMIT 1),
    v.estimated_total,
    v.notes,
    v.status,
    v.scheduled_at,
    v.created_at
FROM (VALUES
    (
        'a1111111-0000-0000-0000-000000000001',
        'TKT-7B29E1',
        'Rian Firmansyah',
        '089637500216',
        'MSI GF63 Thin 15.6',
        'Cleaning & Repasta Arctic MX-4 (Performance)',
        'In-Store',
        'Outlet Codeva',
        'Sandy',
        275000,
        'Konsultasi penurunan suhu gaming dan repaste thermal putty.',
        'In Progress',
        NOW() - INTERVAL '2 hours',
        NOW() - INTERVAL '1 day'
    ),
    (
        'a1111111-0000-0000-0000-000000000002',
        'TKT-4A1B2C',
        'Dimas Aditya',
        '081294790084',
        'Asus VivoBook K513E',
        'Ganti Keyboard & Deep Cleaning',
        'In-Store',
        'Outlet Codeva',
        'Vian',
        350000,
        'Beberapa tombol keyboard lengket terkena kopi.',
        'Ready for Pickup',
        NOW() - INTERVAL '1 day',
        NOW() - INTERVAL '2 days'
    ),
    (
        'a1111111-0000-0000-0000-000000000003',
        'TKT-9C3D4E',
        'Alya Putri',
        '082125319471',
        'Asus TUF Gaming F15',
        'Cleaning & Repasta Arctic MX-6 (The Next)',
        'In-Store',
        'Outlet Codeva',
        'Vian',
        265000,
        'Laptop cepat panas saat bermain game.',
        'Scheduled',
        NOW() + INTERVAL '1 day',
        NOW() - INTERVAL '3 hours'
    )
) AS v(id, ticket_number, guest_name, guest_phone, device_model, activity_name, service_type, location, technician_name, estimated_total, notes, status, scheduled_at, created_at)
ON CONFLICT (id) DO NOTHING;

-- 4. Linimasa Contoh untuk Tiket TKT-7B29E1 & TKT-4A1B2C (Idempoten)
INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by, created_at)
SELECT * FROM (VALUES
    ('a1111111-0000-0000-0000-000000000001'::uuid, 'Unit Diterima di Outlet', 'Perangkat diterima kasir dalam keadaan hidup. Keluhan kipas bising dan suhu cepat naik.', 'Scheduled', 'KASIR', NOW() - INTERVAL '1 day'),
    ('a1111111-0000-0000-0000-000000000001'::uuid, 'Diagnosa & Pembongkaran Awal', 'Heatsink dibuka, thermal paste lama kering dan sirip pendingin berdebu.', 'In Progress', 'Sandy', NOW() - INTERVAL '4 hours'),
    ('a1111111-0000-0000-0000-000000000001'::uuid, 'Aplikasi Thermal Paste Baru', 'Pembersihan chip GPU/CPU selesai, aplikasi Arctic MX-4 baru.', 'In Progress', 'Sandy', NOW() - INTERVAL '1 hour')
) AS t(ticket_id, title, note, status_snapshot, created_by, created_at)
WHERE NOT EXISTS (
    SELECT 1 FROM ticket_timeline tt WHERE tt.ticket_id = 'a1111111-0000-0000-0000-000000000001'::uuid
);

INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by, created_at)
SELECT * FROM (VALUES
    ('a1111111-0000-0000-0000-000000000002'::uuid, 'Unit Diterima di Outlet', 'Keyboard lengket tombol W, A, S, D.', 'Scheduled', 'KASIR', NOW() - INTERVAL '2 days'),
    ('a1111111-0000-0000-0000-000000000002'::uuid, 'Pemasangan Keyboard Pengganti', 'Pelepasan keyboard lama dan pemasangan keyboard OEM baru.', 'In Progress', 'Vian', NOW() - INTERVAL '1 day'),
    ('a1111111-0000-0000-0000-000000000002'::uuid, 'Quality Control & Selesai', 'Semua tuts keyboard dites responsif dan unit siap diambil.', 'Ready for Pickup', 'Vian', NOW() - INTERVAL '2 hours')
) AS t(ticket_id, title, note, status_snapshot, created_by, created_at)
WHERE NOT EXISTS (
    SELECT 1 FROM ticket_timeline tt WHERE tt.ticket_id = 'a1111111-0000-0000-0000-000000000002'::uuid
);

