# Codeva ServiceHub

Platform layanan pelanggan, reservasi servis laptop, pelacakan tiket (`TKT-` & `BKG-`), asisten AI (RAG + database tools), admin inbox, dan integrasi POS Dashboard Toko (`CodevaDashboard`).

Semua layanan sudah tersedia sebagai **prebuilt image `docker.io`**, jadi Anda **tidak perlu build dari source** untuk menjalankan aplikasi.

---

## 1. Pilih File Compose yang Tepat

| Kebutuhan | File Compose | Perintah | Keterangan |
| :--- | :--- | :--- | :--- |
| **Deploy lengkap (rekomendasi utama)** | `compose.full.yaml` | `docker compose -f compose.full.yaml up -d` | Satu file berisi 7 service: Web, POS Internal, API, AI, PostgreSQL, Caddy, dan **WAHA (WhatsApp QR)**. Cocok untuk VPS maupun PaaS (Dokploy/Coolify/Portainer). |
| **Versi ringan tanpa WAHA (rekomendasi alternatif)** | `compose.yaml` | `docker compose up -d` | 6 service inti tanpa container WAHA. Mode default `WHATSAPP_PROVIDER=disabled` (cukup Webchat + Portal Web + Dashboard Toko). |
| `compose.yaml` + WAHA modular | `compose.yaml` + `compose.waha.yaml` | `docker compose -f compose.yaml -f compose.waha.yaml up -d` | Jika ingin memisahkan container WAHA dari stack utama. |

> **Catatan WAHA:** `compose.full.yaml` selalu menyalakan container `codeva_waha`. Agar bot WhatsApp memakainya, isi `WHATSAPP_PROVIDER=waha` beserta kredensial `WAHA_*` di `.env`. Jika tidak butuh WhatsApp, Anda tetap bisa memakai `compose.full.yaml` dengan `WHATSAPP_PROVIDER=disabled`, atau pilih `compose.yaml` agar lebih hemat resource.

---

## 2. Arsitektur Layanan & Container

| Layanan | Container | Image (`docker.io`) | Port Host Default | Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| Reverse Proxy | `codeva_proxy` | `caddy:2.8-alpine` | `38080` (HTTP), `38443` (HTTPS) | Ingress utama portal web & `/api/v1/*` |
| Portal Web & Admin | `codeva_web` | `${DOCKERHUB_USER}/codeva-web:latest` | *(via proxy)* | Portal pelanggan, booking, tracking, chat, FAQ, komplain, `/admin/inbox` |
| Dashboard Toko POS | `codeva_internal_web` | `${DOCKERHUB_USER}/codeva-internal-web:latest` | `38081` *(atau via `POS_DOMAIN`)* | Kasir POS, tiket `TKT-`, stok & teknisi toko |
| Backend API | `codeva_api` | `${DOCKERHUB_USER}/codeva-api:latest` | *(internal `4000`)* | API bisnis, auth `.env`, booking, webhook WA |
| AI Microservice | `codeva_ai` | `${DOCKERHUB_USER}/codeva-ai:latest` | *(internal `8000`)* | Intent routing, RAG `sop_codeva.md` (FastEmbed + NumPy cosine, fallback TF-IDF), tool DB |
| Database | `codeva_postgres` | `postgres:16-alpine` | *(internal `5432`)* | PostgreSQL 16 terisolasi |
| WA Gateway | `codeva_waha` | `devlikeapro/waha:latest` | `38085` | Ada di `compose.full.yaml` atau `compose.waha.yaml`; default mati di `compose.yaml` |

---

## 3. Quick Start (Docker Compose)

### Prasyarat
- Git
- Docker Engine + **Docker Compose v2** (`docker compose`) — direkomendasikan
- Alternatif: Podman + `podman-compose` (ganti `docker compose` dengan `podman-compose`)
- Bash (Linux/macOS, WSL, atau Git Bash di Windows) untuk menjalankan script bantuan di `scripts/`

### Langkah Menjalankan

1. **Clone repository**
   ```bash
   git clone https://github.com/Ijon6k/capstone-asah.git
   cd capstone-asah
   ```

2. **Buat dan atur `.env`**
   - **Cara cepat (disarankan):** otomatis mengisi secret acak untuk `POSTGRES_PASSWORD`, `JWT_SECRET`, `INTERNAL_SERVICE_KEY`, `WAHA_*`, `FONNTE_WEBHOOK_SECRET`, dan `WHATSAPP_VERIFY_TOKEN`.
     ```bash
     ./scripts/init-env.sh
     ```
     *(Jika belum bisa dieksekusi, jalankan `bash ./scripts/init-env.sh`.)*
   - **Atau manual:**
     ```bash
     cp .env.example .env
     chmod 600 .env
     openssl rand -hex 32   # contoh generate JWT_SECRET / INTERNAL_SERVICE_KEY
     ```
     Lalu ganti semua placeholder `change_this_*` / `change_me_*` di `.env`.
   - **Wajib diatur sebelum login:** `ADMIN_PASSWORD`, `SHOP_FOUNDER_PASSWORD`, dan `SHOP_KASIR_PASSWORD` (bagian 4). Di production, ganti juga `POSTGRES_PASSWORD`, `JWT_SECRET`, dan `INTERNAL_SERVICE_KEY`.

3. **Cek aset AI (`knowledge/` & `models/`)**
   - SOP asisten tersedia di `knowledge/sop_codeva.md` dan bisa diedit langsung tanpa rebuild image (cukup restart `codeva_ai`).
   - Seluruh model ML (`models/*.joblib`: intent, sentimen, durasi servis, demand servis, demand sparepart) sudah **dibundel di dalam image `codeva-api` dan `codeva-ai`**, jadi tidak ada langkah unduh manual. Jika ingin memakai file `.joblib` lokal dari `./models/`, buka komentar volume `./models:/app/models:ro,z` di file compose yang dipakai.

4. **Jalankan stack**
   - **Deploy lengkap (termasuk WAHA):**
     ```bash
     docker compose -f compose.full.yaml up -d
     ```
   - **Deploy ringan tanpa WAHA:**
     ```bash
     docker compose up -d
     ```
   - Jika memakai WAHA, pastikan `.env` berisi `WHATSAPP_PROVIDER=waha` beserta `WAHA_API_KEY`, `WAHA_DASHBOARD_PASSWORD`, dan `WAHA_WEBHOOK_HMAC_KEY`.
   - Cek status container:
     ```bash
     docker compose -f compose.full.yaml ps   # sesuaikan file compose yang dipakai
     ```

5. **Akses Aplikasi**
   - Portal Pelanggan: `http://localhost:38080/`
   - Kalender & Booking: `http://localhost:38080/calendar`
   - Lacak Tiket (`TKT-` / `BKG-`): `http://localhost:38080/tracking`
   - Chat AI (Webchat): `http://localhost:38080/chat`
   - FAQ & Pengajuan Komplain: `http://localhost:38080/faq` · `http://localhost:38080/complaints`
   - Admin ServiceHub Login: `http://localhost:38080/admin/login`
   - Dashboard Toko Internal (POS): `http://localhost:38081/`
   - Dashboard WAHA (jika memakai WAHA): `http://localhost:38085/dashboard/`

---

## 4. Panduan Konfigurasi `.env`

### A. Port, Docker Hub & Domain

| Variabel | Default | Wajib Diubah di Prod? | Keterangan |
| :--- | :--- | :--- | :--- |
| `DOCKERHUB_USER` | `ijon6k` | Sesuai registry | Namespace username `docker.io` untuk tarik image |
| `IMAGE_TAG` | `latest` | Opsional | Tag versi rilis image |
| `PROXY_HTTP_PORT` | `38080` | Ya -> `80` (VPS) | Port masuk HTTP Caddy |
| `PROXY_HTTPS_PORT` | `38443` | Ya -> `443` (VPS) | Port masuk HTTPS Caddy |
| `INTERNAL_DASHBOARD_PORT` | `38081` | Opsional | Port lokal Dashboard Toko (`CodevaDashboard`) |
| `APP_DOMAIN` | `codeva.id` | Ya (VPS) | Domain utama portal pelanggan |
| `POS_DOMAIN` | `pos.codeva.id` | Ya (VPS) | Subdomain khusus kasir / toko internal |

### B. Database & Keamanan API

| Variabel | Default | Wajib Diubah di Prod? | Keterangan |
| :--- | :--- | :--- | :--- |
| `POSTGRES_DB` | `servicehub_db` | Opsional | Nama database PostgreSQL |
| `POSTGRES_USER` | `servicehub_user` | Opsional | Username database PostgreSQL |
| `POSTGRES_PASSWORD` | `change_this_postgres_password` | **WAJIB** | Password database (otomatis dibuat oleh `./scripts/init-env.sh`) |
| `SEED_DEMO` | `false` | Opsional | `true` = otomatis isi data demo **hanya saat inisialisasi database pertama kali** (volume `postgres_data` masih kosong) |
| `JWT_SECRET` | *(placeholder)* | **WAJIB** | String acak min. 32 karakter (mis. `openssl rand -hex 32`) untuk tanda tangan cookie login |
| `INTERNAL_SERVICE_KEY` | *(placeholder)* | **WAJIB** | Shared secret acak untuk komunikasi `codeva_api` <-> `codeva_ai` |

### C. Akun Pengelola (ServiceHub Web & Dashboard Toko)

Semua kredensial pengelola diatur langsung dari `.env` (tanpa membuat user lewat SQL manual):

| Variabel | Default | Dipakai Untuk |
| :--- | :--- | :--- |
| `ADMIN_USERNAME` | `admin` | Username login `/admin/login` (`codeva_web`) |
| `ADMIN_EMAIL` | `admin@codeva.id` | Email akun admin ServiceHub |
| `ADMIN_PASSWORD` | `change_this_admin_password` | **WAJIB diisi** untuk login `/admin/login` |
| `ADMIN_FULL_NAME` | `Admin Layanan Codeva` | Nama tampilan admin saat handle percakapan |
| `SHOP_FOUNDER_EMAIL` | `founder@codeva.id` | Login owner / founder di Dashboard Toko (`:38081`) |
| `SHOP_FOUNDER_PASSWORD` | `change_this_founder_password` | **WAJIB diganti** — password Founder Dashboard Toko |
| `SHOP_KASIR_EMAIL` | `kasir@codeva.id` | Login staf kasir di Dashboard Toko (`:38081`) |
| `SHOP_KASIR_PASSWORD` | `change_this_kasir_password` | **WAJIB diganti** — password Kasir Dashboard Toko |

### D. AI & LLM Eksternal (Opsional)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `LLM_PROVIDER` | `openai_compatible` | Mode penyedia LLM (`openai_compatible`, dll.) |
| `LLM_API_KEY` | *(kosong)* | API key OpenAI/OpenRouter/compatible. Jika kosong, AI tetap aktif memakai **RAG SOP + Tool DB**. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Endpoint OpenAI-compatible |
| `LLM_MODEL` | `gpt-4o-mini` | Nama model chat |
| `GEMINI_API_KEY` | *(kosong)* | Alternatif API key langsung Google Gemini |
| `AI_CHAT_RATE_LIMIT_PER_MIN` | `12` | Batas chat per menit per sesi / pengirim WA |
| `AI_CHAT_IP_LIMIT_PER_MIN` | `30` | Batas chat web per menit per IP |
| `AI_CHAT_IP_LIMIT_PER_HOUR` | `120` | Batas chat web per jam per IP |
| `AI_WA_SENDER_LIMIT_PER_HOUR` | `80` | Batas pesan WhatsApp per pengirim per jam |

### E. Identitas Outlet Publik (Opsional)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_OUTLET_ADDRESS` | *(kosong)* | Alamat outlet yang tampil di header/footer web |
| `NEXT_PUBLIC_OUTLET_PHONE` | *(kosong)* | Nomor kontak outlet yang tampil di header/footer web |

Konfigurasi WhatsApp (`WHATSAPP_PROVIDER` dan kredensial per mode) dijelaskan di [Bagian 6](#6-panduan-integrasi-whatsapp-4-mode-agnostik).

---

## 5. Database: Production Bersih vs Seeder Demo

Folder `database/migrations/` berisi **skema tabel (DDL)**, **referensi master dasar** (kategori servis, FAQ standar, aturan jam buka Senin–Sabtu 10.00–22.00 WIB), dan script opsional `999_optional_seed.sh`. **Tidak ada pelanggan dummy, tiket palsu, ataupun password hardcoded** di migrasi SQL.

### Untuk Server Production UMKM (Bersih)
1. Pastikan `ADMIN_PASSWORD`, `SHOP_FOUNDER_PASSWORD`, dan `SHOP_KASIR_PASSWORD` sudah diset di `.env` (dan biarkan `SEED_DEMO=false`).
2. Jalankan `docker compose -f compose.full.yaml up -d` (atau `docker compose up -d` untuk versi ringan) — PostgreSQL otomatis menjalankan `database/migrations/*.sql` saat volume masih baru.
3. Masuk ke Dashboard Toko (`:38081`) atau `/admin/login` untuk menambahkan data teknisi & produk asli milik UMKM.

### Untuk Demo Capstone / Pengujian Lokal
Ada dua cara mengisi data demo:

- **Otomatis saat database pertama kali dibuat:** set `SEED_DEMO=true` di `.env` sebelum menjalankan compose (hanya berlaku jika volume `postgres_data` masih kosong).
- **On-demand kapan saja setelah PostgreSQL menyala:**
  ```bash
  ./scripts/seed-demo.sh
  ```
  Script mengisi 7 teknisi contoh, produk/jasa toko, 3 tiket servis sampel (`TKT-7B29E1` / 4 digit HP `0216`, `TKT-4A1B2C` / `0084`, `TKT-9C3D4E` / `9471`), plus transaksi POS, member, dan riwayat pengeluaran demo. Script bersifat idempoten dan aman dijalankan berulang kali.

### Migrasi untuk Database yang Sudah Berjalan
Jika Anda pull update dan volume `postgres_data` sudah pernah terinisialisasi sebelumnya, jalankan ulang migrasi dengan:
```bash
./scripts/apply-migrations.sh
```

> Untuk mengulang seeding dari nol, hapus volume database terlebih dahulu: `docker compose -f compose.full.yaml down -v` (atau `docker compose down -v`). **Hati-hati: perintah ini menghapus seluruh data database.**

---

## 6. Panduan Integrasi WhatsApp (4 Mode Agnostik)

Backend mendukung 4 mode yang bisa diganti kapan saja **cukup dari variabel `WHATSAPP_PROVIDER` di `.env`** tanpa mengubah kode:

### Mode 1: `WHATSAPP_PROVIDER=disabled` *(Default di `compose.yaml`)*
- Tidak butuh setup WhatsApp.
- Bot AI, `/calendar`, `/tracking`, `/chat`, `/complaints`, dan `/admin/inbox` tetap berjalan penuh melalui Webchat.

### Mode 2: `WHATSAPP_PROVIDER=waha` *(Self-Hosted via Scan QR, Bisa Jalan di `localhost`)*
Cocok untuk development lokal tanpa domain HTTPS atau UMKM yang ingin scan QR langsung:
1. Isi di `.env`:
   - `WHATSAPP_PROVIDER=waha`
   - `WAHA_API_KEY`, `WAHA_DASHBOARD_PASSWORD`, `WAHA_WEBHOOK_HMAC_KEY` (isi string acak aman)
   - `WAHA_SESSION=default`
2. Jalankan stack:
   - **Rekomendasi 1 file (WAHA sudah termasuk):**
     ```bash
     docker compose -f compose.full.yaml up -d
     ```
   - **Atau multi-file dengan `compose.yaml`:**
     ```bash
     docker compose -f compose.yaml -f compose.waha.yaml up -d
     ```
3. Buka Dashboard WAHA di `http://localhost:38085/dashboard/` dan login dengan `WAHA_DASHBOARD_USERNAME` (`admin`) & `WAHA_DASHBOARD_PASSWORD`.
4. Jika Worker berstatus `not connected`, klik ikon edit/connect Server lalu tempel nilai `WAHA_API_KEY` dari `.env` -> **Save**.
5. Klik **Start New** -> pastikan **Name = `default`** -> biarkan **Webhooks kosong** *(sudah terpasang otomatis lewat environment container)* -> klik **Create & Start**.
6. Klik ikon **QR** pada baris session `default`, lalu scan dari **WhatsApp HP -> Perangkat Tertaut**.
7. Setelah status menjadi **`WORKING`**, uji chat dari nomor WA lain ke nomor bot tersebut.

### Mode 3: `WHATSAPP_PROVIDER=fonnte` *(SaaS Gateway Cloud Indonesia — Tanpa Image Tambahan)*
> Fonnte adalah layanan cloud berbayar (`https://fonnte.com`), sehingga **tidak memerlukan container Docker tambahan**.
1. Daftar & hubungkan nomor WhatsApp Anda melalui dashboard `md.fonnte.com`.
2. Pastikan aplikasi Codeva sudah terpasang di domain HTTPS publik (`https://<APP_DOMAIN>`).
3. Di `.env`, ubah:
   - `WHATSAPP_PROVIDER=fonnte`
   - `FONNTE_TOKEN=<token_device_dari_fonnte>`
   - `FONNTE_WEBHOOK_SECRET=<string_acak_rahasia>`
4. Pada pengaturan **Webhook URL** di dashboard Fonnte, masukkan:
   ```text
   https://<APP_DOMAIN>/api/v1/webhooks/fonnte?token=<FONNTE_WEBHOOK_SECRET>
   ```
5. Reload API sesuai file compose yang dipakai:
   ```bash
   # Jika memakai compose.full.yaml:
   docker compose -f compose.full.yaml up -d --force-recreate codeva_api
   # Jika memakai compose.yaml (+ compose.waha.yaml):
   docker compose -f compose.yaml -f compose.waha.yaml up -d --force-recreate codeva_api
   ```
   Jika sebelumnya memakai WAHA, hentikan container WAHA (`docker compose stop codeva_waha` untuk `compose.full.yaml`, atau `docker compose -f compose.yaml -f compose.waha.yaml stop codeva_waha`).

### Mode 4: `WHATSAPP_PROVIDER=meta` *(WhatsApp Cloud API Resmi Meta)*
Membutuhkan domain HTTPS publik dan akun Meta Business yang telah terverifikasi:
1. Di `.env`, ubah:
   - `WHATSAPP_PROVIDER=meta`
   - `WHATSAPP_API_VERSION=v23.0`
   - `WHATSAPP_PHONE_NUMBER_ID=<id_nomor_meta>`
   - `WHATSAPP_ACCESS_TOKEN=<permanent_system_user_token>`
   - `WHATSAPP_VERIFY_TOKEN=<token_verifikasi_buatan_sendiri>`
   - `WHATSAPP_APP_SECRET=<app_secret_dari_meta_dashboard>`
2. Reload API dengan file compose yang dipakai (lihat perintah pada Mode 3).
3. Di **Meta App Dashboard -> WhatsApp -> Configuration -> Webhook**:
   - Callback URL: `https://<APP_DOMAIN>/api/v1/webhooks/whatsapp`
   - Verify token: samakan dengan `WHATSAPP_VERIFY_TOKEN`
   - Subscribe field: **`messages`**.

### Perintah Cepat Pelanggan di Chat WhatsApp
- **`0`** atau **`admin`** / **`cs`** -> Menyambungkan obrolan ke staf admin di `/admin/inbox`.
- **`/reset`** (atau **`batal`** saat antre admin) -> Membatalkan antrean admin dan mengaktifkan Asisten AI kembali.
- **`/help`** atau **`?`** -> Menampilkan panduan perintah cepat dan status sesi aktif.

---

## 7. Go-Live Production di VPS & Domain HTTPS

1. Arahkan DNS domain `APP_DOMAIN` (portal web) dan `POS_DOMAIN` (kasir/toko) ke IP VPS Anda.
2. Di `.env`, set `PROXY_HTTP_PORT=80`, `PROXY_HTTPS_PORT=443`, `APP_DOMAIN`, dan `POS_DOMAIN`.
3. Buka [Caddyfile](Caddyfile):
   - Beri komentar (`#`) pada blok `:80 { ... }` bagian atas.
   - Hapus komentar (`#`) pada 2 blok domain di bagian bawah (`{$APP_DOMAIN}` dan `{$POS_DOMAIN}`).
4. Jalankan dengan profil produksi (auto-restart & limit memori):
   ```bash
   # Deploy lengkap (WAHA termasuk):
   docker compose -f compose.full.yaml -f docker/compose.prod.yaml up -d

   # Atau versi ringan tanpa WAHA:
   docker compose -f compose.yaml -f docker/compose.prod.yaml up -d
   ```
   Caddy otomatis menerbitkan dan memperpanjang sertifikat SSL Let's Encrypt gratis.

---

## 8. Deployment ke PaaS (Dokploy / Coolify / Portainer)

Jika Anda mendeploy menggunakan antarmuka grafis (GUI) seperti Dokploy atau Coolify yang mengharuskan **1 file compose saja**:

1. **Gunakan file `compose.full.yaml`** di root repository (rekomendasi deploy lengkap). File ini sudah menyatukan ke-7 service (`codeva_proxy`, `codeva_web`, `codeva_internal_web`, `codeva_api`, `codeva_ai`, `codeva_postgres`, dan `codeva_waha`) serta semua volume persisten.
2. **Langkah di Dokploy:**
   - Masuk ke Dokploy Dashboard -> Buat Project / Service baru -> Pilih **Compose**.
   - Pada source provider, pilih **GitHub** (atau Git) lalu hubungkan ke repository Anda (branch `main`).
   - Pada kolom **Compose Path**, isi `compose.full.yaml` (atau `compose.yaml` jika memilih versi ringan tanpa WAHA).
   - Buka tab **Environment**, salin isi `.env` Anda (termasuk `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`, `JWT_SECRET`, dsb). Jika tidak ingin memakai WAHA, set `WHATSAPP_PROVIDER=disabled`.
   - Klik **Deploy**.
3. Dokploy otomatis menarik seluruh prebuilt container dari Docker Hub, menginisialisasi database PostgreSQL, menyalakan Caddy proxy, dan (pada `compose.full.yaml`) mengaktifkan WAHA QR gateway pada port `38085`.

---

## 9. Build Lokal & Push Image ke `docker.io`

Untuk kebutuhan development dari source Dockerfile atau mem-build & mem-push ulang image ke Docker Hub, lihat panduan lengkapnya di [docker/README.md](docker/README.md).

---

## 10. Troubleshooting Singkat

- **`docker compose` tidak menemukan file/service:** pastikan menjalankan perintah dari root repository dan memakai `-f` yang konsisten (`compose.full.yaml` vs `compose.yaml`).
- **Port `38080`/`38081`/`38085` sudah terpakai:** ubah `PROXY_HTTP_PORT`, `PROXY_HTTPS_PORT`, `INTERNAL_DASHBOARD_PORT`, atau `WAHA_PORT` di `.env`.
- **`SEED_DEMO=true` tidak mengisi data:** seeding otomatis hanya berjalan saat volume `postgres_data` pertama kali dibuat. Untuk database yang sudah ada, jalankan `./scripts/seed-demo.sh`.
- **Login admin/toko gagal:** periksa `ADMIN_PASSWORD`, `SHOP_FOUNDER_PASSWORD`, dan `SHOP_KASIR_PASSWORD` di `.env`, lalu recreate container API.
- **Bot WA tidak membalas:** pastikan `WHATSAPP_PROVIDER` sesuai mode, container WAHA (jika dipakai) berstatus `WORKING`, dan log API dicek dengan `docker compose logs -f codeva_api`.
- **SOP AI tidak berubah setelah edit:** restart container AI (`docker compose restart codeva_ai`, sesuaikan file compose).
