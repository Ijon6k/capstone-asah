#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

PG_USER="${POSTGRES_USER:-servicehub_user}"
PG_DB="${POSTGRES_DB:-servicehub_db}"
SEED_FILE="database/seeds/001_demo_data.sql"

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "codeva_postgres"; then
  ENGINE="docker"
elif command -v podman >/dev/null 2>&1 && podman ps --format '{{.Names}}' 2>/dev/null | grep -qx "codeva_postgres"; then
  ENGINE="podman"
else
  echo "Error: Container 'codeva_postgres' belum berjalan. Jalankan 'compose up -d' terlebih dahulu." >&2
  exit 1
fi

echo "Mengisi data demo dari ${SEED_FILE} ke database '${PG_DB}' via ${ENGINE}..."
"$ENGINE" exec -i codeva_postgres psql -U "$PG_USER" -d "$PG_DB" -v ON_ERROR_STOP=1 < "$SEED_FILE"
echo "Selesai! Contoh tiket untuk lacak: TKT-7B29E1 (4 digit HP: 0216), TKT-4A1B2C (0084)."

