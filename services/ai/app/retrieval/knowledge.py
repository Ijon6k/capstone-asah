"""Knowledge Base SOP Resmi Codeva ServiceHub.

Berisi informasi operasional, estimasi biaya, garansi, dan kebijakan servis
untuk menjawab pertanyaan pelanggan secara akurat dan bersahabat.
"""

KNOWLEDGE_ENTRIES = [
    {
        "topic": "JAM_OPERASIONAL",
        "keywords": ["buka", "tutup", "jam", "operasional", "hari", "minggu", "libur", "sabtu"],
        "answer": "Outlet servis Codeva buka setiap hari Senin sampai Sabtu pukul 10.00 - 22.00 WIB, dan tutup pada hari Minggu. Kamu bisa cek jam jadwal yang masih kosong langsung di halaman Booking Servis ya!",
    },
    {
        "topic": "LOKASI",
        "keywords": ["alamat", "lokasi", "tempat", "cabang", "gerai", "outlet", "di mana", "stasiun"],
        "answer": "Outlet utama kami berlokasi di Codeva Service Center, Gedung IT Hub Lantai 1, Jl. Telekomunikasi No. 1. Lokasinya sangat mudah dijangkau, sekitar 5 menit dari stasiun terdekat. Kami tunggu kedatangannya ya!",
    },
    {
        "topic": "ESTIMASI_BIAYA",
        "keywords": ["biaya", "harga", "tarif", "berapa", "ongkos", "ganti", "baterai", "lcd", "thermal", "ram", "ssd"],
        "answer": "Pengecekan awal dan konsultasi kerusakan di meja servis kami GRATIS jika kamu melanjutkan pengerjaan servis! Untuk estimasi umum:\n- Pembersihan kipas & ganti thermal paste: Rp75.000\n- Instal ulang OS & software standar: Rp100.000\n- Penggantian komponen (baterai, LCD, keyboard, RAM, SSD): Mulai Rp150.000 + harga suku cadang sesuai tipe laptop kamu.",
    },
    {
        "topic": "GARANSI",
        "keywords": ["garansi", "klaim", "rusak lagi", "jaminan", "syarat garansi"],
        "answer": "Setiap pengerjaan servis di Codeva dilindungi garansi resmi! Garansi jasa pengerjaan berlaku selama 30 hari kalender, dan suku cadang baru bergaransi 90 hari. Cukup bawa atau sebutkan nomor tanda terima servis kamu saat klaim ya.",
    },
    {
        "topic": "METODE_PEMBAYARAN",
        "keywords": ["bayar", "pembayaran", "qris", "transfer", "kartu", "kredit", "debit", "tunai", "cash"],
        "answer": "Kami menerima berbagai metode pembayaran: tunai (cash), scan QRIS (GoPay, OVO, Dana, ShopeePay, m-Banking), transfer antar bank, serta kartu debit/kredit tanpa biaya tambahan.",
    },
    {
        "topic": "KOMPLAIN",
        "keywords": ["komplain", "kecewa", "rusak lagi", "keluhan", "lama", "lambat", "ganti rugi", "protes"],
        "answer": "Mohon maaf yang sebesar-besarnya atas ketidaknyamanan yang kamu alami. Kami sangat peduli dengan kepuasan kamu. Kamu bisa langsung mengisi formulir di menu Keluhan Pelanggan atau ketik '0' agar langsung terhubung dengan staf admin kami untuk penanganan prioritas ya.",
    },
]


from pathlib import Path
from ..config import settings


def load_sop_markdown() -> str:
    """Membaca dokumen SOP resmi Codeva dari filesystem container atau lokal untuk konteks RAG."""
    candidate_paths = [
        Path(settings.SOP_PATH),
        Path("./knowledge/sop_codeva.md"),
        Path("/app/knowledge/sop_codeva.md"),
        Path("../knowledge/sop_codeva.md"),
        Path("../../knowledge/sop_codeva.md"),
    ]
    for p in candidate_paths:
        try:
            if p.exists() and p.is_file():
                return p.read_text(encoding="utf-8")
        except Exception:
            continue
    return ""


def find_knowledge_answer(user_message: str, min_matches: int = 1) -> str | None:
    """Pencocokan kata kunci (fallback paling lemah). `min_matches` dinaikkan oleh assistant.py saat model
    intent kurang yakin, supaya satu kata umum (mis. "lama") tidak memicu jawaban yang tidak nyambung."""
    msg = user_message.lower()
    for entry in KNOWLEDGE_ENTRIES:
        match_count = sum(1 for kw in entry["keywords"] if kw in msg)
        if match_count >= min_matches:
            return entry["answer"]
    return None
