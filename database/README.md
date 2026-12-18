# Skema & Manajemen Basis Data PostgreSQL

Modul ini mengelola skema basis data relasional terisolasi untuk **Codeva ServiceHub & Codeva Tech**.

---

## 1. Prinsip Isolasi & Production-Ready
- Kontainer AI (`codeva_ai`) **tidak memiliki akses TCP atau kredensial langsung ke database**; seluruh data bisnis dibaca melalui Express API (`codeva_api`).
- Folder `migrations/` memuat **skema DDL, data referensi wajib** (kategori layanan, FAQ standar, business settings, jam operasional, dedup webhook), dan script opsional `999_optional_seed.sh` — **bebas pelanggan dummy, tiket palsu, dan password hardcoded**.
- Folder `seeds/` bersifat **on-demand** (tidak otomatis dijalankan saat inisialisasi PostgreSQL produksi). Data demo hanya masuk jika `SEED_DEMO=true` diset **sebelum inisialisasi pertama** atau saat menjalankan `./scripts/seed-demo.sh`.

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
│   ├── 011_whatsapp_webhook_dedup.sql
│   └── 999_optional_seed.sh   # Menjalankan seeder otomatis jika SEED_DEMO=true
├── seeds/
│   └── 001_demo_data.sql       # Data demo on-demand (teknisi, produk POS, tiket TKT-, transaksi, member, pengeluaran)
├── schema/
└── README.md
```

---

## 3. Eksekusi Migrasi & Seeder
- **Inisialisasi awal:** `compose.yaml` dan `compose.full.yaml` memetakan `./database/migrations/` ke `/docker-entrypoint-initdb.d/` dan `./database/seeds/` ke `/database/seeds/`. PostgreSQL menjalankannya otomatis saat volume `postgres_data` masih kosong.
- **Seeding otomatis saat inisialisasi:** set `SEED_DEMO=true` di `.env` sebelum pertama kali menjalankan stack.
- **Migrasi susulan (jika DB volume sudah ada sebelumnya):**
  ```bash
  ./scripts/apply-migrations.sh
  ```
- **Mengisi data demo untuk pengujian / presentasi (kapan saja saat container PostgreSQL berjalan):**
  ```bash
  ./scripts/seed-demo.sh
  ```
