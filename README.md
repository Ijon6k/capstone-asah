# Codeva ServiceHub

> Platform Layanan Pelanggan Terpadu untuk Pelacakan Servis, Pengajuan Keluhan, Bantuan Berbasis AI, dan Konsol Admin Layanan Codeva.

---

## 1. Ringkasan & Masalah yang Diselesaikan
**Codeva ServiceHub** adalah aplikasi layanan pelanggan yang dirancang untuk mengatasi masalah transparansi progres perbaikan perangkat elektronik dan tingginya beban pertanyaan berulang pada staf customer support Codeva.

Sistem ini menghubungkan:
1. **Portal Web Pelanggan**: Pengecekan status servis instan dan formulir keluhan terstruktur.
2. **Asisten AI (RAG & Tool Calling)**: Penjawab FAQ SOP garansi dan bot pelacak status.
3. **Integrasi WhatsApp**: Saluran percakapan resmi via WhatsApp Cloud API Meta.
4. **Kotak Masuk Admin (Admin Inbox)**: Pengelolaan tiket komplain dan pengambilalihan obrolan (*human takeover*).
5. **Alur Kerja Data Science**: Eksperimen klasifikasi intent pelanggan bahasa Indonesia berbasis Google Colab.

Aplikasi dan basis data internal Codeva yang telah ada **tetap beroperasi mandiri dan tidak disentuh**. ServiceHub beroperasi pada basis data terisolasi dan data benchmark sintetis non-PII.

---

## 2. Cakupan Fitur Utama (MVP Scope)
- **Pelacakan Servis Mandiri**: Pelanggan melacak status menggunakan nomor servis (format `SRV-YYYY-XXXX`) dan verifikasi 4 digit terakhir nomor telepon. Tanpa registrasi akun.
- **Pengajuan Keluhan (Complaints)**: Formulir publik dengan unggahan bukti foto, menghasilkan nomor tiket unik (`CMP-YYYYMMDD-XXXX`).
- **Asisten AI (RAG & Tools)**: Menjawab pertanyaan berdasarkan dokumen SOP resmi Codeva dan mengeksekusi tool pengecekan status via API terproteksi.
- **Eskalasi Operator Manusia**: Pengalihan seketika ke admin manusia jika pelanggan meminta (termasuk mengetik `0`) atau terdeteksi keluhan kritis.
- **Konsol Kotak Masuk Admin**: Antarmuka web bagi staf CS untuk membalas percakapan, mengambil alih kendali dari AI, dan memperbarui status komplain.
- **Eksperimen Data Science / ML**: Satu notebook Google Colab terpadu 22 seksi untuk klasifikasi 6 kelas intent percakapan pelanggan.

---

## 3. Tumpukan Teknologi (Technology Stack)
- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, font **Plus Jakarta Sans**, aksen **Emerald Restrained**.
- **Backend API**: Node.js, Bun runtime, Express.js, TypeScript, validasi Zod, autentikasi JWT cookie.
- **AI Microservice**: Python 3.12+, FastAPI, Pydantic, provider LLM, in-memory cosine similarity RAG.
- **Data Science**: Python 3, Google Colab, Scikit-learn, TF-IDF N-gram, LinearSVC.
- **Basis Data**: PostgreSQL 16 (terisolasi dalam jaringan privat `codeva-net`).
- **Ingress & Reverse Proxy**: Caddy 2.8+ (satu-satunya host ingress di port 80/443).
- **Orkestrasi Deployment**: Podman 5.8+ & Podman Compose (Rootless).

---

## 4. Struktur Repositori

```text
codeva-servicehub/
├── apps/
│   └── web/                     # Frontend Next.js 16 (Portal Pelanggan & Admin Inbox)
├── services/
│   ├── api/                     # Backend Express API (Otoritas data & logika bisnis)
│   └── ai/                      # AI Microservice FastAPI (Intent, RAG & Tool Calling)
├── data-science/                # Eksperimen DS/ML Google Colab
│   ├── notebooks/               # codeva_ds_ml.ipynb (Single unified Colab notebook 22 seksi)
│   ├── datasets/                # Dataset benchmark sintetis (raw/ & processed/, zero PII)
│   ├── src/                     # Modul Python reusable (preprocessing, training, eval, inference)
│   ├── artifacts/               # Serialisasi model (.joblib & metadata JSON)
│   ├── tests/                   # Unit test assert mandiri
│   └── requirements.txt         # Kebutuhan paket Python DS
├── database/                    # Skema PostgreSQL
│   ├── migrations/              # 001_initial_schema.sql
│   ├── seeds/                   # 001_seed_dev_data.sql
│   └── README.md
├── deploy/                      # Orkestrasi multi-environment & Reverse Proxy
│   ├── compose.yaml             # Konfigurasi dasar Podman Compose
│   ├── compose.dev.yaml         # Override lokal development (live mount)
│   ├── compose.prod.yaml        # Override staging/produksi (limits & restart)
│   ├── reverse-proxy/           # Caddyfile deklaratif
│   └── README.md
├── docs/                        # Dokumentasi rekayasa sistem publik
│   ├── architecture/            # Arsitektur sistem, batas layanan, aliran data
│   ├── product/                 # Spesifikasi produk, persona, user journeys, MVP
│   ├── features/                # Spesifikasi detail 6 fitur MVP
│   ├── services/                # Spesifikasi teknis setiap service
│   ├── api/                     # Dokumentasi API publik & internal
│   ├── database/                # Skema data, kamus data, kebijakan retensi
│   ├── ai/                      # Arsitektur AI, RAG, guardrails, evaluasi
│   ├── data-science/            # Metodologi eksperimen & alur artefak model
│   ├── development/             # Rencana implementasi, workstream, kontrak API, strategi tes
│   ├── design/                  # Desain sistem, 12 aturan anti-slop, UX writing
│   ├── security/                # STRIDE threat model, OWASP checklist, otorisasi
│   └── deployment/              # Rencana deployment Podman, backup, operasi
├── docs/internal/               # Dokumentasi kerja internal AI (diabaikan Git)
│   ├── ai-instructions/         # Standar operasional agent AI
│   ├── agent-workflows/         # Alur kerja spesifik & inventori skill
│   ├── internal-planning/       # Keputusan tertunda & register risiko
│   ├── review-checklists/       # Checklist audit anti-slop & keamanan
│   └── prompt-templates/        # Template prompt sistem AI
├── scripts/                     # Script bantu automasi & verifikasi
├── tests/                       # Pengujian integrasi & end-to-end
├── .env.example                 # Template variabel lingkungan
├── .gitignore                   # Aturan pengabaian file Git
└── README.md                    # Dokumentasi utama proyek
```

---

## 5. Alur Kerja Data Science di Google Colab

Seluruh alur kerja eksperimen terkonsolidasi dalam satu notebook utama:
👉 **`data-science/notebooks/codeva_ds_ml.ipynb`**

### 22 Seksi Wajib:
1. Pendahuluan Proyek
2. Tujuan Eksperimen
3. Sumber Dataset
4. Pengaturan Lingkungan (Colab Setup)
5. Pemuatan Dataset (Drive / Upload / Inline Fallback)
6. Validasi Integritas Data
7. Penilaian Kualitas Data
8. Analisis Data Eksploratif (EDA)
9. Pembersihan Teks Bahasa Indonesia
10. Rekayasa Fitur (TF-IDF N-Gram)
11. Definisi Target Intent
12. Pembagian Data (Stratified Train/Val/Test Split)
13. Model Baseline (Multinomial Naive Bayes)
14. Eksperimen Model (Logistic Regression & LinearSVC)
15. Evaluasi Kinerja (Precision, Recall, Macro F1)
16. Analisis Kesalahan (Confusion Matrix)
17. Pemilihan Model Terbaik
18. Ekspor Artefak Model (`.joblib` & `.json`)
19. Pemuatan Artefak Model
20. Demonstrasi Inferensi
21. Kesimpulan Eksperimen
22. Keterbatasan & Rencana Lanjutan

Notebook dirancang *self-contained* dengan jalur data fleksibel, zero-PII, dan fallback inline sehingga dapat dieksekusi di Google Colab tanpa upload berkas eksternal.

---

## 6. Pengaturan Pengembangan Lokal (Development Setup)

### Prasyarat
- **Bun**: `bun --version` (>= 1.1)
- **Python**: `python3 --version` (>= 3.11)
- **Podman & Podman Compose**: `podman --version` (>= 5.0)

### Langkah Konfigurasi
1. Salin template variabel lingkungan:
   ```bash
   cp .env.example .env
   chmod 600 .env
   ```
2. Sesuaikan kredensial di dalam berkas `.env`.
3. Jalankan kluster kontainer Podman Compose:
   ```bash
   podman-compose -f deploy/compose.yaml up -d --build
   ```
4. Verifikasi status kontainer dan isolasi port:
   ```bash
   podman ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
   ```
   *Catatan Keamanan: Hanya kontainer `codeva_proxy` yang boleh mempublikasikan port 80 dan 443 ke host.*

5. Akses antarmuka:
   - Portal Publik: `http://localhost/`
   - Pelacakan Servis: `http://localhost/tracking`
   - Pengajuan Komplain: `http://localhost/complaints`
   - Admin Login: `http://localhost/admin/login`
   - Health Check API: `http://localhost/api/v1/health`

---

## 7. Pengujian & Verifikasi Kualitas (Testing)
- **Unit Test Data Science**:
  ```bash
  python3 data-science/tests/test_pipeline.py
  ```
- **Backend API**:
  ```bash
  cd services/api && bun test
  ```
- **AI Microservice**:
  ```bash
  cd services/ai && pytest
  ```
- **Audit Anti-Slop Frontend**:
  ```bash
  grep -rnE "(bg-gradient|backdrop-blur|shadow-lg|rounded-2xl)" apps/web/src/
  ```

---

## 8. Status Implementasi Saat Ini & Batasan

- **Status Saat Ini**: **Milestone 1 Selesai** (Perencanaan komprehensif, penataan repositori, pemisahan dokumentasi publik/internal, pembuatan notebook Colab 22 seksi, pembuatan skema basis data awal, konfigurasi Podman Compose, dan penetapan kontrak kesiapan implementasi).
- **Implementasi Fitur Penuh**: Tahap Milestone 2 (Backend API & Database), Milestone 3 (FastAPI AI), Milestone 4 (Frontend Web), dan Milestone 5 (WhatsApp Webhook) direncanakan dan siap dieksekusi setelah persetujuan pimpinan teknis.
- **Keterbatasan**: Eksperimen Data Science menggunakan dataset benchmark sintetis non-PII; sinkronisasi ke basis data internal Codeva yang telah ada tidak dilakukan demi keamanan.

---

## 9. Indeks Dokumentasi Rekayasa Publik
Daftar lengkap dokumentasi teknis sistem tersedia di:
👉 [**Indeks Dokumentasi Teknis (`docs/README.md`)**](docs/README.md)
