"""
preprocessing.py - Preprocessing teks intent classification Codeva ServiceHub.

Semua langkah di sini STATELESS: hasilnya hanya bergantung pada teks yang
diproses, tidak "belajar" apa pun dari data. Jadi aman dipakai sama persis di
data training, data testing, dan saat inference di FastAPI.
"""
import re

# Pola "SRV" ini hanya pola yang DITEMUKAN di dataset (SRV-0214, srv-0623),
# BUKAN format nomor tracking final. Perlu dikonfirmasi dengan tim FS.
SERVICE_CODE_PATTERN = r"\bsrv-?\d+\b"
SERVICE_CODE_TOKEN = "kodeservis"
QUESTION_TOKEN = "tandatanya"

# Normalisasi singkatan/slang umum bahasa Indonesia. Kunci TIDAK diturunkan dari
# data test; sebagian kunci tidak muncul di data train dan berlaku untuk input baru.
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

    keep_question_mark=False -> semua tanda baca dibuang (varian A, default).
    keep_question_mark=True  -> '?' diubah jadi token 'tandatanya' (varian B,
                                untuk dibandingkan lewat cross-validation).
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
