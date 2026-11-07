# Skema & Manajemen Basis Data PostgreSQL

Modul ini mengelola skema basis data relasional untuk **Codeva ServiceHub**.

---

## 1. Prinsip Isolasi Keras (Hard Isolation)
- Basis data ini **TERPISAH SEPENUHNYA** dari database internal Codeva yang sudah ada.
- Tidak ada foreign key atau koneksi silang ke database lama.
- Kontainer AI (`codeva_ai`) **DILARANG MEMILIKI AKSES** jaringan TCP atau kredensial langsung ke database ini. Seluruh pembacaan data bisnis wajib melalui Express API (`codeva_api`).

---

## 2. Struktur Berkas
```text
database/
├── migrations/
│   └── 001_initial_schema.sql  # DDL tabel, ENUM, dan index
├── seeds/
│   └── 001_seed_dev_data.sql   # Data fiktif non-PII untuk pengujian
├── schema/                     # Referensi diagram skema
└── README.md
```

---

## 3. Eksekusi Migrasi Lokal
Pada lingkungan Podman / Docker Compose:
- Berkas di `migrations/` dan `seeds/` dipetakan ke direktori `/docker-entrypoint-initdb.d/` kontainer PostgreSQL saat inisialisasi awal.
- Perintah manual via CLI:
  ```bash
  podman exec -i codeva_postgres psql -U servicehub_user -d servicehub_db < database/migrations/001_initial_schema.sql
  podman exec -i codeva_postgres psql -U servicehub_user -d servicehub_db < database/seeds/001_seed_dev_data.sql
  ```
