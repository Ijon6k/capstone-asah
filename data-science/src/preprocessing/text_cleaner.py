"""Modul pembersihan teks dan normalisasi slang percakapan bahasa Indonesia.

ponytail: normalisasi berbasis kamus regex sederhana, cukup untuk teks pendek CS.
"""

import re
from typing import Dict

# Kamus singkatan percakapan pelanggan layanan servis
SLANG_MAP: Dict[str, str] = {
    "sy": "saya",
    "kmrn": "kemarin",
    "brapa": "berapa",
    "brp": "berapa",
    "udh": "sudah",
    "sdh": "sudah",
    "tdk": "tidak",
    "ga": "tidak",
    "gak": "tidak",
    "ngga": "tidak",
    "nggak": "tidak",
    "bs": "bisa",
    "dgn": "dengan",
    "kpn": "kapan",
    "gmn": "bagaimana",
    "msh": "masih",
    "bgt": "banget",
    "blm": "belum",
    "benerin": "perbaiki",
    "servisan": "servis",
    "hub": "hubungkan",
    "cs": "customer service",
}


def clean_indonesian_text(text: str) -> str:
    """Bersihkan teks input pelanggan:

    - Huruf kecil (lowercasing).
    - Preservasi angka '0' sebagai penanda handoff admin manusia.
    - Normalisasi slang umum.
    - Hapus spasi berlebih.
    """
    if not isinstance(text, str):
        return ""

    raw = text.strip()
    # Preservasi khusus: angka 0 tunggal adalah intent handoff admin
    if raw == "0":
        return "0"

    # Lowercase
    cleaned = raw.lower()

    # Hapus URL jika ada
    cleaned = re.sub(r"https?://\S+|www\.\S+", "", cleaned)

    # Hapus karakter selain alfanumerik dan spasi
    cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", cleaned)

    # Normalisasi kata slang berbasis token
    tokens = cleaned.split()
    normalized_tokens = [SLANG_MAP.get(token, token) for token in tokens]

    return " ".join(normalized_tokens).strip()
