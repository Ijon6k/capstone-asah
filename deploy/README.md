# Panduan Deployment Podman & Reverse Proxy

Modul ini memuat orkestrasi kontainer menggunakan **Podman Compose** dan **Caddy Reverse Proxy**.

---

## 1. Topologi Layanan

| Nama Kontainer | Layanan | Port Internal | Port Host (Publik) | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `codeva_proxy` | Caddy 2 | 80, 443 | `80:80`, `443:443` | Satu-satunya gerbang masuk host |
| `codeva_web` | Next.js 16 | 3000 | Tidak ada | Web portal & Admin inbox |
| `codeva_api` | Express API | 4000 | Tidak ada | Otoritas data & aturan bisnis |
| `codeva_ai` | FastAPI | 8000 | Tidak ada | RAG in-memory & LLM gateway |
| `codeva_postgres` | PostgreSQL 16 | 5432 | Tidak ada | Database relasional terisolasi |

---

## 2. Menjalankan Kluster

### A. Konfigurasi Dasar
```bash
podman-compose -f deploy/compose.yaml up -d
```

### B. Mode Pengembangan (Live Mount Kode)
```bash
podman-compose -f deploy/compose.yaml -f deploy/compose.dev.yaml up -d
```

### C. Mode Produksi
```bash
podman-compose -f deploy/compose.yaml -f deploy/compose.prod.yaml up -d
```

---

## 3. Verifikasi Keamanan Ingress
Pastikan port internal tidak bocor ke host:
```bash
podman ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```
Hanya `codeva_proxy` yang boleh memiliki binding port publik `0.0.0.0:80` dan `0.0.0.0:443`.
