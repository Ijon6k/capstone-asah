-- ==============================================================================
-- Codeva ServiceHub — Seed Data Pengembangan & Pengujian Lokal
-- File: 001_seed_dev_data.sql
-- Kredensial Admin Bawaan: admin / AdminPass123!
-- Hash Bcrypt ($2a$10$w...): $2b$10$EPD.E39vL8.yO7gA.k3N.O5YjE9R5q1w3p3F1f8E5z0Y1y2w3u4v5
-- ==============================================================================

-- 1. Admin Akun Uji
INSERT INTO admins (id, username, email, password_hash, full_name, role)
VALUES (
    'a0000000-0000-0000-0000-000000000001',
    'admin',
    'admin@servicehub.local',
    '$2b$10$0S/KdkY58BsUzxqV8/enMeeQy90AwtmXKOUOJN7Bbwku8l9UNjixy',
    'Admin Layanan Codeva',
    'SUPER_ADMIN'
) ON CONFLICT (username) DO UPDATE 
SET password_hash = EXCLUDED.password_hash;

-- 2. Mock Pelanggan (Data Fiktif - Zero PII)
INSERT INTO customers (id, phone, name)
VALUES 
    ('c0000000-0000-0000-0000-000000000001', '6281234567890', 'Budi Santoso'),
    ('c0000000-0000-0000-0000-000000000002', '6289876543210', 'Siti Rahmawati')
ON CONFLICT (phone) DO NOTHING;

-- 3. Mock Data Servis
INSERT INTO services (
    id, service_number, customer_id, device_type, device_brand, device_model,
    reported_issue, technician_notes, current_status, estimated_completion, received_at
)
VALUES 
    (
        'b0000000-0000-0000-0000-000000000001',
        'SRV-2026-0042',
        'c0000000-0000-0000-0000-000000000001',
        'Laptop',
        'Asus',
        'ROG Zephyrus G14',
        'Layar bergaris dan kipas berbunyi keras',
        'Panel LCD pengganti sudah dipesan, menunggu kiriman',
        'IN_PROGRESS',
        NOW() + INTERVAL '3 days',
        NOW() - INTERVAL '1 day'
    ),
    (
        'b0000000-0000-0000-0000-000000000002',
        'SRV-2026-0089',
        'c0000000-0000-0000-0000-000000000002',
        'Laptop',
        'Lenovo',
        'ThinkPad T14 Gen 2',
        'Baterai drop cepat dan tidak mengisi di atas 60%',
        'Penggantian modul baterai 50Wh original selesai diuji',
        'READY_FOR_PICKUP',
        NOW() - INTERVAL '2 hours',
        NOW() - INTERVAL '2 days'
    )
ON CONFLICT (service_number) DO NOTHING;

-- 4. Riwayat Status Servis
INSERT INTO service_history (service_id, status, note, created_by, created_at)
VALUES
    ('b0000000-0000-0000-0000-000000000001', 'RECEIVED', 'Unit diterima di meja servis outlet', 'Staf Frontdesk', NOW() - INTERVAL '24 hours'),
    ('b0000000-0000-0000-0000-000000000001', 'DIAGNOSING', 'Pemeriksaan display controller dan konektor eDP', 'Teknisi 1', NOW() - INTERVAL '20 hours'),
    ('b0000000-0000-0000-0000-000000000001', 'IN_PROGRESS', 'Pemasangan display panel baru dan pembersihan kipas pendingin', 'Teknisi 1', NOW() - INTERVAL '4 hours'),
    ('b0000000-0000-0000-0000-000000000002', 'RECEIVED', 'Unit ThinkPad diterima untuk servis baterai', 'Staf Frontdesk', NOW() - INTERVAL '48 hours'),
    ('b0000000-0000-0000-0000-000000000002', 'IN_PROGRESS', 'Instalasi modul baterai baru', 'Teknisi 2', NOW() - INTERVAL '10 hours'),
    ('b0000000-0000-0000-0000-000000000002', 'READY_FOR_PICKUP', 'Uji coba charging 100% lulus, siap diambil pelanggan', 'Teknisi 2', NOW() - INTERVAL '2 hours');
