# Panduan Docker Build & Push Image (`docker.io`)

Folder `docker/` berisi file override untuk kebutuhan **pengembangan lokal dari source Dockerfile** dan **tuning produksi**, melengkapi `compose.full.yaml` dan `compose.yaml` di root repository yang menggunakan prebuilt images.

---

## 1. Daftar File Compose

| File | Posisi | Fungsi |
| :--- | :--- | :--- |
| `compose.full.yaml` | Root | **Rekomendasi deploy lengkap all-in-one**: 7 service termasuk WAHA dalam 1 file tunggal (cocok untuk VPS langsung, Dokploy, Coolify, Portainer) |
| `compose.yaml` | Root | Rekomendasi versi ringan: pull prebuilt image dari `docker.io`, webchat standar tanpa WAHA |
| `compose.waha.yaml` | Root | File modular terpisah kontainer `codeva_waha` untuk mode multi-compose (`-f compose.yaml -f compose.waha.yaml`) |
| `docker/compose.build.yaml` | `docker/` | Override `build:` dari `Dockerfile` lokal (`apps/web`, `CodevaDashboard`, `services/api`, `services/ai`) |
| `docker/compose.dev.yaml` | `docker/` | Override live-mount source code & expose PostgreSQL di `127.0.0.1:5432` |
| `docker/compose.prod.yaml` | `docker/` | Override `restart: always` & batasan memori kontainer |

---

## 2. Development Lokal (Build dari Source Dockerfile)

Jalankan perintah berikut dari **root repository**:

```bash
# Build & jalankan dari source lokal (tanpa WAHA)
podman-compose -f compose.yaml -f docker/compose.build.yaml up -d --build

# Build & jalankan beserta WAHA (WhatsApp QR)
podman-compose -f compose.yaml -f docker/compose.build.yaml -f compose.waha.yaml up -d --build
```

*(Ganti `podman-compose` dengan `docker compose` jika memakai Docker Engine.)*

> **Catatan `CodevaDashboard`:** Repo dashboard toko berada pada repository terpisah (`CodevaDashboard/`, di-ignore oleh `.gitignore` repo utama). Pastikan folder `CodevaDashboard/` ada di root repo jika ingin mem-build ulang `codeva-internal-web` dari source.

---

## 3. Build & Push 4 Custom Image ke `docker.io`

Untuk merilis versi baru ke Docker Hub sehingga penerima/UMKM cukup menarik image dan menjalankan `docker compose -f compose.full.yaml up -d` (atau `docker compose up -d`):

```bash
export DOCKERHUB_USER=ijon6k
export VERSION=0.1.0

# 1. Login ke Docker Hub (memakai Access Token dari hub.docker.com -> Account Settings -> Security)
podman login docker.io   # atau: docker login

# 2. Build seluruh 4 custom image dengan tag latest
podman-compose -f compose.yaml -f docker/compose.build.yaml build

# 3. Tambahkan tag versi SemVer (0.1.0) tanpa rebuild ulang
for svc in codeva-web codeva-internal-web codeva-api codeva-ai; do
  podman tag docker.io/$DOCKERHUB_USER/$svc:latest docker.io/$DOCKERHUB_USER/$svc:$VERSION
done

# 4. Push tag versi (0.1.0) dan latest ke registry docker.io (ganti 'podman' dengan 'docker' jika pakai Docker Engine)
for svc in codeva-web codeva-internal-web codeva-api codeva-ai; do
  podman push docker.io/$DOCKERHUB_USER/$svc:$VERSION
  podman push docker.io/$DOCKERHUB_USER/$svc:latest
done
```

> - Pastikan keempat repository di Docker Hub berstatus **Public** (atau jalankan `docker login` di VPS owner jika dibuat Private).
> - `services/api/Dockerfile` dan `services/ai/Dockerfile` otomatis di-build dengan **context root repository (`.`)** via `docker/compose.build.yaml` agar `models/` dan `knowledge/` ikut masuk ke dalam image rilis.

---

## 4. Verifikasi Keamanan Port Ingress

Pastikan port database (`5432`), API (`4000`), dan AI (`8000`) **tidak terekspos ke publik**:

```bash
podman ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

Pada kondisi standar, hanya `codeva_proxy` (`38080`/`80`, `38443`/`443`), `codeva_internal_web` (`38081` jika belum dipindah ke subdomain `POS_DOMAIN`), dan `codeva_waha` (`38085` jika memakai `compose.full.yaml` atau `compose.waha.yaml`) yang mempublikasikan port ke host.
