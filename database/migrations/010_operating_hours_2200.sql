-- ==============================================================================
-- Migration 010: Jam Operasional Resmi Codeva (Senin - Sabtu 10:00 - 22:00 WIB, Minggu Tutup)
-- ==============================================================================

-- 1. Perbarui jam kerja Senin (1) s/d Sabtu (6) seluruh teknisi aktif menjadi 10:00 - 22:00 WIB
UPDATE technician_schedules ts
SET start_time = '10:00:00'::time,
    end_time = '22:00:00'::time,
    is_active = TRUE
FROM technicians t
WHERE ts.technician_id = t.id
  AND t.is_active = TRUE
  AND ts.day_of_week BETWEEN 1 AND 6;

-- 2. Pastikan hari kerja Senin - Sabtu tersedia untuk setiap teknisi aktif yang belum punya row
INSERT INTO technician_schedules (technician_id, day_of_week, start_time, end_time, is_active)
SELECT t.id, d.day, '10:00:00'::time, '22:00:00'::time, TRUE
FROM technicians t
CROSS JOIN (VALUES (1), (2), (3), (4), (5), (6)) AS d(day)
WHERE t.is_active = TRUE
  AND NOT EXISTS (
    SELECT 1 FROM technician_schedules ts
    WHERE ts.technician_id = t.id AND ts.day_of_week = d.day
  )
ON CONFLICT (technician_id, day_of_week) DO UPDATE
SET start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    is_active = TRUE;

-- 3. Pastikan hari Minggu (day_of_week = 0) berstatus tutup
UPDATE technician_schedules
SET is_active = FALSE
WHERE day_of_week = 0;

-- 4. Perbarui FAQ jam operasional di tabel faqs agar konsisten
UPDATE faqs
SET answer = 'Outlet servis buka setiap hari Senin sampai Sabtu pukul 10.00 - 22.00 WIB, dan tutup pada hari Minggu.'
WHERE LOWER(question) LIKE '%jam operasional%';
