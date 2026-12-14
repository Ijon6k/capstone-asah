"""
preprocessing.py - Preprocessing teks Codeva ServiceHub (intent & sentimen).

Semua langkah STATELESS: hasilnya hanya bergantung pada teks yang diproses, tidak
"belajar" apa pun dari data. Jadi aman dipakai sama persis pada data training, data
testing, dan saat inference di FastAPI.

Perubahan dibanding versi eksperimen awal (ai-engineering/eksperimen_awal/preprocessing.py):
- SERVICE_CODE_PATTERN diperluas dari hanya `SRV-<angka>` menjadi semua format nomor
  yang dipakai backend: SRV-2026-0042, TKT-7B29E1, BKG-20261105-0012.
  Langkah lainnya identik.

PENTING: modul ini di-pickle bersama pipeline (lewat functools.partial). Jangan ganti nama
modul/fungsinya tanpa melatih ulang model, atau joblib.load akan gagal.
"""
import re

# Menangkap SRV-0214, srv0214, SRV-2026-0042, TKT-7B29E1, BKG-20261105-0012.
# Syarat: awalan srv/tkt/bkg + minimal satu digit di badan kode.
SERVICE_CODE_PATTERN = r"\b(?:srv|tkt|bkg)-?(?=[a-z0-9-]*\d)[a-z0-9]+(?:-[a-z0-9]+)*\b"
SERVICE_CODE_TOKEN = "kodeservis"
QUESTION_TOKEN = "tandatanya"

# Normalisasi singkatan/slang umum bahasa Indonesia. Kunci TIDAK diturunkan dari data test.
# Sengaja TIDAK memuat typo acak dan TIDAK menyatukan kata ganti orang kedua
# (kamu/lo/anda), karena itu sinyal 'other'.
SLANG_MAP = {
    "gak": "tidak", "ga": "tidak", "gk": "tidak", "nggak": "tidak",
    "nggk": "tidak", "ngga": "tidak", "enggak": "tidak", "engga": "tidak",
    "tdk": "tidak",
    "blm": "belum", "belom": "belum",
    "udah": "sudah", "udh": "sudah", "sdh": "sudah", "dah": "sudah",
    "kpn": "kapan", "brp": "berapa",
    "sy": "saya", "aku": "saya", "gue": "saya", "gua": "saya",
    "laptopku": "laptop saya",
    "kalo": "kalau", "klo": "kalau",
    "lptp": "laptop",
    "tknisi": "teknisi", "tknisinya": "teknisinya",
    "tlg": "tolong",
    "makasih": "terima kasih", "mksh": "terima kasih",
    "thx": "terima kasih", "thanks": "terima kasih",
    "yg": "yang", "sm": "sama",
    "bs": "bisa", "bsa": "bisa",
    "bgt": "banget", "bangt": "banget",
    "utk": "untuk",
    "dateng": "datang", "dtg": "datang", "dtng": "datang",
    "msh": "masih", "lg": "lagi",
    "kakak": "kak", "min": "admin",
}


def preprocess_text(text, keep_question_mark=False):
    """Bersihkan satu kalimat pelanggan.

    keep_question_mark=False -> semua tanda baca dibuang (varian A).
    keep_question_mark=True  -> '?' diubah jadi token 'tandatanya' (varian B).
    """
    s = str(text).lower().strip()
    s = re.sub(SERVICE_CODE_PATTERN, f" {SERVICE_CODE_TOKEN} ", s)  # 1. kode servis
    s = re.sub(r"\b([a-z]+)2\b", r"\1 \1", s)                       # 2. kira2 -> kira kira
    s = s.replace("-", " ")                                         # 3. kelar-kelar -> kelar kelar
    if keep_question_mark:                                          # 4. tanda tanya (opsional)
        s = s.replace("?", f" {QUESTION_TOKEN} ")
    s = re.sub(r"[^a-z0-9\s]", " ", s)                              # 5. buang tanda baca lain
    s = re.sub(r"([a-z])\1{2,}", r"\1", s)                          # 6. lamaaa -> lama
    s = " ".join(SLANG_MAP.get(tok, tok) for tok in s.split())      # 7. normalisasi slang
    return " ".join(s.split())                                      # 8. rapikan spasi
