# Codeva ServiceHub

Platform layanan pelanggan, reservasi servis laptop, pelacakan tiket (`TKT-` & `BKG-`), asisten AI (RAG + database tools), admin inbox, dan integrasi POS Dashboard Toko (`CodevaDashboard`).

---

## 1. Arsitektur Layanan & Container

| Layanan | Container | Image (`docker.io`) | Port Host Default | Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| Reverse Proxy | `codeva_proxy` | `caddy:2.8-alpine` | `38080` (HTTP), `38443` (HTTPS) | Ingress utama portal web & `/api/v1/*` |
| Portal Web & Admin | `codeva_web` | `${DOCKERHUB_USER}/codeva-web:latest` | *(via proxy)* | Portal pelanggan, booking, tracking, `/admin/inbox` |
| Dashboard Toko POS | `codeva_internal_web` | `${DOCKERHUB_USER}/codeva-internal-web:latest` | `38081` *(atau via `POS_DOMAIN`)* | Kasir POS, tiket `TKT-`, stok & teknisi toko |
| Backend API | `codeva_api` | `${DOCKERHUB_USER}/codeva-api:latest` | *(internal `4000`)* | API bisnis, auth `.env`, booking, webhook WA |
| AI Microservice | `codeva_ai` | `${DOCKERHUB_USER}/codeva-ai:latest` | *(internal `8000`)* | Intent routing, RAG `sop_codeva.md`, tool DB |
| Database | `codeva_postgres` | `postgres:16-alpine` | *(internal `5432`)* | PostgreSQL 16 terisolasi |
| *(Opsional)* WA Gateway | `codeva_waha` | `devlikeapro/waha:latest` | `38085` | Hanya aktif jika menjalankan `compose.waha.yaml` |

> **Catatan:** Secara default, `compose.yaml` di root **langsung menarik prebuilt image dari `docker.io`** dan **tidak menjalankan WAHA** (hanya mode Webchat AI + Portal Web + Dashboard Toko).

---

## 2. Quick Start (Production / Demo via Image `docker.io`)

### Prasyarat
- Git
- Docker + Docker Compose v2 **atau** Podman + `podman-compose`

### Langkah Menjalankan
1. **Clone repository**
   ```bash
   git clone https://github.com/Ijon6k/capstone-asah.git
   cd capstone-asah
   ```
2. **Buat dan atur `.env`**
   - **Cara cepat (otomatis isi `JWT_SECRET`, `POSTGRES_PASSWORD`, `INTERNAL_SERVICE_KEY`, & token acak lain):**
     ```bash
     ./scripts/init-env.sh
     ```
   - **Atau manual:**
     ```bash
     cp .env.example .env
     chmod 600 .env
     # Generate secret acak (32 bytes / 64 hex karakter) untuk JWT_SECRET & INTERNAL_SERVICE_KEY:
     openssl rand -hex 32
     ```
   Buka `.env`, lalu atur **akun Admin & Toko** (`ADMIN_PASSWORD`, `SHOP_FOUNDER_PASSWORD`, `SHOP_KASIR_PASSWORD` pada Bagian 4). *(Jika pakai cara manual, pastikan juga mengganti `POSTGRES_PASSWORD`, `JWT_SECRET`, dan `INTERNAL_SERVICE_KEY` dengan hasil string acak.)*

3. **Cek aset AI (`knowledge/` & `models/`)**
   - File SOP asisten sudah tersedia di `knowledge/sop_codeva.md` dan dapat diedit langsung tanpa rebuild image.
   - Keempat model ML (`models/*.joblib`) sudah **dibundel di dalam image `codeva-api` dan `codeva-ai`** (`docker.io`), sehingga tidak perlu langkah manual. Jika suatu saat melatih ulang model lewat `data-science/` dan ingin memakai file `.joblib` lokal dari `./models/`, buka komentar volume `./models:/app/models:ro,z` di `compose.yaml`.

4. **Jalankan seluruh stack**
   ```bash
   # Menggunakan Docker:
   docker compose up -d

   # Atau menggunakan Podman:
   podman-compose up -d
   ```
   *(Jika butuh sekaligus WhatsApp self-hosted via scan QR WAHA, tambahkan `-f compose.waha.yaml`.)*

5. **Akses Aplikasi**
   - Portal Pelanggan: `http://localhost:38080/`
   - Kalender & Booking: `http://localhost:38080/calendar`
   - Lacak Tiket (`TKT-` / `BKG-`): `http://localhost:38080/tracking`
   - Admin ServiceHub Login: `http://localhost:38080/admin/login`
   - Dashboard Toko Internal (POS): `http://localhost:38081/`

---

## 3. Panduan Lengkap Konfigurasi `.env`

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
| `POSTGRES_PASSWORD` | `servicehub_secure_pass` | **WAJIB** | Password database (otomatis dibuat oleh `./scripts/init-env.sh`) |
| `JWT_SECRET` | *(placeholder)* | **WAJIB** | String acak bebas bikinan sendiri (min. 32 karakter, mis. via `openssl rand -hex 32` atau `./scripts/init-env.sh`) untuk tanda tangan cookie login |
| `INTERNAL_SERVICE_KEY` | *(placeholder)* | **WAJIB** | Shared secret acak bikinan sendiri untuk komunikasi `codeva_api` <-> `codeva_ai` |

### C. Akun Pengelola (ServiceHub Web & Dashboard Toko)

Semua kredensial pengelola diatur **langsung dari satu blok yang sama di `.env`** (tanpa perlu membuat user lewat SQL manual):

| Variabel | Default | Dipakai Untuk |
| :--- | :--- | :--- |
| `ADMIN_USERNAME` | `admin` | Username login `/admin/login` (`codeva_web`) |
| `ADMIN_EMAIL` | `admin@codeva.id` | Email akun admin ServiceHub |
| `ADMIN_PASSWORD` | *(kosong di `.env.example`)* | **WAJIB diisi di prod** untuk login `/admin/login` |
| `ADMIN_FULL_NAME` | `Admin Layanan Codeva` | Nama tampilan admin saat handle percakapan |
| `SHOP_FOUNDER_EMAIL` | `founder@codeva.id` | Login owner / founder di Dashboard Toko (`:38081`) |
| `SHOP_FOUNDER_PASSWORD` | `codeva123` | **WAJIB diganti** — password Founder Dashboard Toko |
| `SHOP_KASIR_EMAIL` | `kasir@codeva.id` | Login staf kasir di Dashboard Toko (`:38081`) |
| `SHOP_KASIR_PASSWORD` | `codeva123` | **WAJIB diganti** — password Kasir Dashboard Toko |

### D. AI & LLM Eksternal (Opsional)

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `LLM_API_KEY` | *(kosong)* | API key OpenAI/OpenRouter/compatible. Jika kosong, AI tetap aktif memakai **RAG SOP + Tool DB**. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Endpoint OpenAI-compatible |
| `LLM_MODEL` | `gpt-4o-mini` | Nama model chat |
| `GEMINI_API_KEY` | *(kosong)* | Alternatif API key langsung Google Gemini |
| `AI_CHAT_RATE_LIMIT_PER_MIN` | `12` | Batas wajar chat per menit per sesi / pengirim WA (plus batas panjang `1.500` karakter) |
| `AI_CHAT_IP_LIMIT_PER_MIN` | `30` | Batas chat web per menit per IP (`120`/jam) agar token LLM aman dari spam |

---

## 4. Database Bersih (Production) vs Seeder Demo On-Demand

Folder `database/migrations/` hanya berisi **skema tabel (DDL)** dan **referensi master dasar** (kategori servis, FAQ standar, aturan jam buka Senin–Sabtu 10.00–22.00 WIB). **Tidak ada pelanggan dummy, tiket palsu, ataupun password hardcoded.**

### Untuk Server Production UMKM (Bersih)
1. Pastikan `ADMIN_PASSWORD`, `SHOP_FOUNDER_PASSWORD`, dan `SHOP_KASIR_PASSWORD` sudah diset di `.env`.
2. Jalankan `compose up -d` — PostgreSQL otomatis menjalankan `database/migrations/*.sql`.
3. Masuk ke Dashboard Toko (`:38081`) atau `/admin/login` untuk menambahkan data teknisi & produk asli milik UMKM.

### Untuk Demo Capstone / Pengujian Lokal (On-Demand)
Jalankan script berikut **kapan saja setelah container PostgreSQL menyala** untuk mengisi 7 teknisi contoh, 13 produk/jasa toko, serta 3 tiket servis sampel (`TKT-7B29E1` / 4 digit HP `0216`, `TKT-4A1B2C` / `0084`, `TKT-9C3D4E` / `9471`):
```bash
./scripts/seed-demo.sh
```
*(Script bersifat idempoten dan aman dijalankan berulang kali.)*

Jika Anda melakukan pull update dan volume `postgres_data` sudah pernah terinisialisasi sebelumnya, jalankan ulang migrasi terbaru dengan:
```bash
./scripts/apply-migrations.sh
```

---

## 5. Panduan Integrasi WhatsApp (4 Mode Agnostik)

Backend mendukung 4 mode yang bisa diganti kapan saja **cukup dari variabel `WHATSAPP_PROVIDER` di `.env`** tanpa mengubah kode:

### Mode 1: `WHATSAPP_PROVIDER=disabled` *(Default)*
- Tidak butuh setup WhatsApp.
- Bot AI, `/calendar`, `/tracking`, dan `/admin/inbox` tetap berjalan penuh melalui Webchat (`/chat`).

### Mode 2: `WHATSAPP_PROVIDER=waha` *(Self-Hosted via Scan QR, Bisa Jalan di `localhost`)*
Cocok untuk development lokal tanpa domain HTTPS atau UMKM yang ingin scan QR langsung:
1. Isi di `.env`:
   - `WHATSAPP_PROVIDER=waha`
   - `WAHA_API_KEY`, `WAHA_DASHBOARD_PASSWORD`, `WAHA_WEBHOOK_HMAC_KEY` (isi string acak aman)
   - `WAHA_SESSION=default`
2. Jalankan stack:
   - **Mode CLI VPS (Multi-File):**
     ```bash
     docker compose -f compose.yaml -f compose.waha.yaml up -d
     ```
   - **Mode PaaS GUI / Dokploy / Coolify (1 File Tunggal Lengkap):**
     ```bash
     docker compose -f compose.full.yaml up -d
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
5. Reload API (`docker compose up -d --force-recreate codeva_api`). Jika sebelumnya memakai WAHA, matikan WAHA dengan `docker compose -f compose.yaml -f compose.waha.yaml stop codeva_waha`.

### Mode 4: `WHATSAPP_PROVIDER=meta` *(WhatsApp Cloud API Resmi Meta)*
Membutuhkan domain HTTPS publik dan akun Meta Business yang telah terverifikasi:
1. Di `.env`, ubah:
   - `WHATSAPP_PROVIDER=meta`
   - `WHATSAPP_API_VERSION=v23.0`
   - `WHATSAPP_PHONE_NUMBER_ID=<id_nomor_meta>`
   - `WHATSAPP_ACCESS_TOKEN=<permanent_system_user_token>`
   - `WHATSAPP_VERIFY_TOKEN=<token_verifikasi_buatan_sendiri>`
   - `WHATSAPP_APP_SECRET=<app_secret_dari_meta_dashboard>`
2. Reload API: `docker compose up -d --force-recreate codeva_api`.
3. Di **Meta App Dashboard -> WhatsApp -> Configuration -> Webhook**:
   - Callback URL: `https://<APP_DOMAIN>/api/v1/webhooks/whatsapp`
   - Verify token: samakan dengan `WHATSAPP_VERIFY_TOKEN`
   - Subscribe field: **`messages`**.

### Perintah Cepat Pelanggan di Chat WhatsApp
- **`0`** atau **`admin`** / **`cs`** -> Menyambungkan obrolan ke staf admin di `/admin/inbox`.
- **`/reset`** (atau **`batal`** saat antre admin) -> Membatalkan antrean admin dan mengaktifkan Asisten AI kembali.
- **`/help`** atau **`?`** -> Menampilkan panduan perintah cepat dan status sesi aktif.

---

## 6. Go-Live Production di VPS & Domain HTTPS

1. Arahkan DNS domain `APP_DOMAIN` (portal web) dan `POS_DOMAIN` (kasir/toko) ke IP VPS Anda.
2. Di `.env`, set `PROXY_HTTP_PORT=80`, `PROXY_HTTPS_PORT=443`, `APP_DOMAIN`, dan `POS_DOMAIN`.
3. Buka [Caddyfile](Caddyfile):
   - Beri komentar (`#`) pada blok `:80 { ... }` bagian atas.
   - Hapus komentar (`#`) pada 2 blok domain di bagian bawah (`{$APP_DOMAIN}` dan `{$POS_DOMAIN}`).
4. Jalankan dengan profil produksi (auto-restart & limit memori):
   ```bash
   docker compose -f compose.yaml -f docker/compose.prod.yaml up -d
   ```
   Caddy otomatis menerbitkan dan memperpanjang sertifikat SSL Let's Encrypt gratis.

---

## 7. Deployment ke PaaS (Dokploy / Coolify / Portainer)

Jika Anda mendeploy menggunakan antarmuka grafis (GUI) seperti Dokploy atau Coolify yang mengharuskan **1 file compose saja**:

1. **Gunakan file `compose.full.yaml`** di root repository. File ini sudah menyatukan ke-7 service (`codeva_proxy`, `codeva_web`, `codeva_internal_web`, `codeva_api`, `codeva_ai`, `codeva_postgres`, dan `codeva_waha`) serta semua volume persisten.
2. **Langkah di Dokploy:**
   - Masuk ke Dokploy Dashboard -> Buat Project / Service baru -> Pilih **Compose**.
   - Pada source provider, pilih **GitHub** (atau Git) lalu hubungkan ke repository Anda (branch `main`).
   - Pada kolom **Compose Path**, isi: `compose.full.yaml` (atau jika memilih Webchat tanpa WhatsApp WAHA, isi `compose.yaml`).
   - Buka tab **Environment**, salin isi `.env` Anda (termasuk `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`, `JWT_SECRET`, dsb).
   - Klik **Deploy**.
3. Dokploy otomatis menarik seluruh prebuilt container dari Docker Hub, menginisialisasi database PostgreSQL, menyalakan Caddy proxy, dan mengaktifkan WAHA QR gateway pada port `38085`.

---

## 8. Build Lokal & Push Image ke `docker.io`

Untuk kebutuhan development dari source Dockerfile atau mem-build & mem-push ulang image ke Docker Hub, lihat panduan lengkapnya di [docker/README.md](docker/README.md).
