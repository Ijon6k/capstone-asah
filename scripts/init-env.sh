#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
  echo "File .env sudah ada dan tidak ditimpa."
  echo "Jika ingin generate ulang secret baru secara manual, jalankan: openssl rand -hex 32"
  exit 0
fi

gen_hex() {
  local bytes="${1:-32}"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    od -An -tx1 -N "$bytes" /dev/urandom | tr -d ' \n'
  fi
}

cp .env.example .env
chmod 600 .env

# Ganti placeholder secret acak (bukan password login manusia agar mudah diingat/diatur manual)
POSTGRES_PWD="$(gen_hex 16)"
JWT_SEC="$(gen_hex 32)"
INT_KEY="$(gen_hex 24)"
WAHA_KEY="$(gen_hex 24)"
WAHA_PWD="$(gen_hex 12)"
WAHA_HMAC="$(gen_hex 32)"
FONNTE_SEC="$(gen_hex 24)"
META_VERIFY="$(gen_hex 16)"

sed -i \
  -e "s|POSTGRES_PASSWORD=change_this_postgres_password|POSTGRES_PASSWORD=${POSTGRES_PWD}|" \
  -e "s|JWT_SECRET=change_this_random_jwt_secret_min_32_chars|JWT_SECRET=${JWT_SEC}|" \
  -e "s|INTERNAL_SERVICE_KEY=change_this_random_internal_service_key|INTERNAL_SERVICE_KEY=${INT_KEY}|" \
  -e "s|WAHA_API_KEY=change_me_waha_api_key|WAHA_API_KEY=${WAHA_KEY}|" \
  -e "s|WAHA_DASHBOARD_PASSWORD=change_me_waha_dashboard_password|WAHA_DASHBOARD_PASSWORD=${WAHA_PWD}|" \
  -e "s|WAHA_WEBHOOK_HMAC_KEY=change_me_waha_hmac_secret|WAHA_WEBHOOK_HMAC_KEY=${WAHA_HMAC}|" \
  -e "s|FONNTE_WEBHOOK_SECRET=change_me_fonnte_webhook_secret|FONNTE_WEBHOOK_SECRET=${FONNTE_SEC}|" \
  -e "s|WHATSAPP_VERIFY_TOKEN=change_me_meta_verify_token|WHATSAPP_VERIFY_TOKEN=${META_VERIFY}|" \
  .env

echo "File .env berhasil dibuat dari .env.example dengan secret acak aman (POSTGRES_PASSWORD, JWT_SECRET, INTERNAL_SERVICE_KEY, dll)."
echo "Langkah selanjutnya: buka .env dan atur ADMIN_PASSWORD, SHOP_FOUNDER_PASSWORD, serta SHOP_KASIR_PASSWORD sesuai pilihan Anda."

