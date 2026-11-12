-- ==============================================================================
-- Codeva Tech — Migration 009: Two-Way Booking <-> Service Tickets Sync & Cleanup
-- File: 009_sync_booking_tickets_and_cleanup.sql
-- ==============================================================================

-- 1. Tambahkan tautan booking_id & duration_minutes pada service_tickets
ALTER TABLE service_tickets
    ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL;

ALTER TABLE service_tickets
    ADD COLUMN IF NOT EXISTS duration_minutes INT NOT NULL DEFAULT 60;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_tickets_booking_id
    ON service_tickets(booking_id)
    WHERE booking_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_service_tickets_tech_sched
    ON service_tickets(technician_id, scheduled_at, status);

-- 2. Backfill technician_id untuk tiket lama yang baru menyimpan technician_name (teks)
UPDATE service_tickets st
SET technician_id = t.id
FROM technicians t
WHERE st.technician_id IS NULL
  AND st.technician_name IS NOT NULL
  AND LOWER(TRIM(st.technician_name)) = LOWER(TRIM(t.full_name));

-- 3. Backfill booking_id untuk tiket yang berasal dari Online Booking sebelumnya
UPDATE service_tickets st
SET booking_id = b.id,
    duration_minutes = COALESCE(sc.duration_minutes, st.duration_minutes, 60)
FROM bookings b
LEFT JOIN service_categories sc ON sc.id = b.category_id
WHERE st.booking_id IS NULL
  AND st.notes IS NOT NULL
  AND st.notes LIKE '%' || b.booking_number || '%';

-- 4. Nonaktifkan 3 teknisi dummy awal (004) agar daftar aktif seragam memakai 7 teknisi riil UMKM
UPDATE technicians
SET is_active = FALSE, updated_at = NOW()
WHERE email IN (
    'ahmad.rizki@codeva.local',
    'dian.pratama@codeva.local',
    'fajar.ramadhan@codeva.local'
);

-- 5. Pastikan tiket online booking yang belum memiliki entri timeline mendapat titik awal
INSERT INTO ticket_timeline (ticket_id, title, note, status_snapshot, created_by, created_at)
SELECT
    st.id,
    'Reservasi Online Diterima',
    COALESCE(st.notes, 'Reservasi servis online dikonfirmasi oleh sistem.'),
    COALESCE(st.status, 'Scheduled'),
    'SYSTEM',
    COALESCE(st.created_at, NOW())
FROM service_tickets st
WHERE st.booking_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM ticket_timeline tt WHERE tt.ticket_id = st.id
  );

