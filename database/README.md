# Skema & Manajemen Basis Data PostgreSQL

Modul ini mengelola skema basis data relasional terisolasi untuk **Codeva ServiceHub & Codeva Tech**.

---

## 1. Prinsip Isolasi & Production-Ready
- Kontainer AI (`codeva_ai`) **tidak memiliki akses TCP atau kredensial langsung ke database**; seluruh data bisnis dibaca melalui Express API (`codeva_api`).
- Folder `migrations/` hanya memuat **skema DDL dan data referensi wajib** (kategori layanan, FAQ standar, business settings, jam operasional, dedup webhook) — **bebas pelanggan dummy, tiket palsu, dan password hardcoded**.
- Folder `seeds/` bersifat **on-demand** (tidak otomatis dijalankan saat inisialisasi PostgreSQL produksi).

---

## 2. Struktur Berkas
```text
database/
├── migrations/
│   ├── 001_initial_schema.sql
│   ├── 003_technician_availability_and_booking_schema.sql
│   ├── 004_master_categories_faq_settings.sql
│   ├── 005_analytics_forecast_and_audit_schema.sql
│   ├── 006_unified_codeva_modular_schema.sql
│   ├── 009_sync_booking_tickets_and_cleanup.sql
│   ├── 010_operating_hours_2200.sql
│   └── 011_whatsapp_webhook_dedup.sql
├── seeds/
│   └── 001_demo_data.sql       # Data demo on-demand (teknisi contoh, produk POS, tiket TKT-)
├── schema/
└── README.md
```

---

## 3. Eksekusi Migrasi & Seeder
- **Inisialisasi awal:** `compose.yaml` memetakan `./database/migrations/` ke `/docker-entrypoint-initdb.d/` secara otomatis saat volume `postgres_data` masih kosong.
- **Migrasi susulan (jika DB volume sudah ada sebelumnya):**
  ```bash
  ./scripts/apply-migrations.sh
  ```
- **Mengisi data demo untuk pengujian / presentasi:**
  ```bash
  ./scripts/seed-demo.sh
  ```
