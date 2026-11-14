#!/bin/sh
set -e

# ==============================================================================
# Codeva ServiceHub — Automated Seed on Database Initialization
# ==============================================================================
# Script ini otomatis dijalankan oleh PostgreSQL entrypoint saat pertama kali
# database dibuat.
# Jika SEED_DEMO=true di environment (.env / Dokploy), data demo akan otomatis diisi.
# Jika SEED_DEMO=false (default), database tetap bersih untuk keperluan production.
# ==============================================================================

if [ "$SEED_DEMO" = "true" ] || [ "$SEED_DEMO" = "1" ]; then
    echo "=========================================================="
    echo "[Codeva DB Init] SEED_DEMO=true terdeteksi!"
    echo "[Codeva DB Init] Mengisi data demo dari /database/seeds/001_demo_data.sql..."
    echo "=========================================================="
    if [ -f "/database/seeds/001_demo_data.sql" ]; then
        psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /database/seeds/001_demo_data.sql
        echo "[Codeva DB Init] Selesai! Data demo berhasil dimasukkan."
    else
        echo "[Codeva DB Init] Peringatan: File /database/seeds/001_demo_data.sql tidak ditemukan."
    fi
else
    echo "[Codeva DB Init] SEED_DEMO=false atau tidak diset. Database diinisialisasi bersih untuk production."
fi

