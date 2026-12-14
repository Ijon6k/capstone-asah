"""
rag_score_probe.py - mengukur kualitas pencarian RAG (peringkat-1 + skor) pada server AI yang SEDANG BERJALAN.

Tujuan: mendapatkan data nyata (embedding MiniLM asli) untuk menentukan ambang skor "cukup relevan untuk dijawab".
Mengirim ke POST /api/v1/rag/search; tidak memanggil LLM.

    # terminal 1: uvicorn sedang jalan (INTERNAL_SERVICE_KEY sudah di-set)
    # terminal 2 (venv aktif, dari folder merged):
    python ai-engineering/rag_score_probe.py --key <INTERNAL_SERVICE_KEY>
Hasil: ai-engineering/hasil/rag_scores_<mode>.csv + ringkasan di layar.
"""
import argparse
import csv
import json
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# (grup, pertanyaan, potongan nama bagian SOP yang diharapkan; "" = harusnya tidak ada jawaban relevan)
CASES = [
    ("dalam_konteks", "Biaya ganti keyboard laptop berapa ya?", "3.2"),
    ("dalam_konteks", "Garansi servis berlaku berapa lama?", "4. Kebijakan Garansi"),
    ("dalam_konteks", "Toko buka sampai jam berapa sih?", "1.2"),
    ("dalam_konteks", "Apakah bisa bayar pakai QRIS?", "3.3"),
    ("dalam_konteks", "Besok ada teknisi yang kosong jam 3 sore?", "5. Prosedur"),
    ("dalam_konteks", "Servisnya lama banget, saya kecewa", "6. Penanganan"),
    ("dalam_konteks", "Bisa upgrade RAM sekalian nggak?", "3.2"),
    ("dalam_konteks", "Kalau laptop mati total masih bisa diperbaiki?", "3.2"),
    ("dalam_konteks", "Alamat tokonya di mana?", "1.1"),
    ("dalam_konteks", "Ada garansi untuk baterai baru?", "4. Kebijakan Garansi"),
    ("dalam_konteks", "Berapa biaya ganti thermal paste?", "3.1"),
    ("dalam_konteks", "Data saya aman nggak kalau servis di sini?", "7. Keamanan"),
    ("gaul_typo", "bang kemarin gue servis termal paste ntu gransinya brp lama ya", "4. Kebijakan Garansi"),
    ("gaul_typo", "min garansi servis brp lama ya", "4. Kebijakan Garansi"),
    ("gaul_typo", "gransinya brp lama bang", "4. Kebijakan Garansi"),
    ("gaul_typo", "kmrn gue servis keyboard, garansinya sampe kapan ya?", "4. Kebijakan Garansi"),
    ("gaul_typo", "toko buka jam brp aja min", "1.2"),
    ("gaul_typo", "bisa bayar pake gopay atau ovo ga?", "3.3"),
    ("gaul_typo", "ongkos servis lcd berapaan ya kak", "3.2"),
    ("gaul_typo", "biaya ganti thermal paste brp sih bang", "3.1"),
    ("di_luar_konteks", "Siapa presiden Indonesia sekarang?", ""),
    ("di_luar_konteks", "Gimana cara bikin sambal yang awet disimpan lama?", ""),
    ("di_luar_konteks", "Bantu aku ngerjain PR matematika tentang integral dong", ""),
    ("di_luar_konteks", "Rekomendasi film Korea yang bagus apa?", ""),
    ("di_luar_konteks", "Tolong buatkan kode Python untuk kalkulator sederhana", ""),
    ("di_luar_konteks", "Berapa kurs dolar hari ini?", ""),
    ("di_luar_konteks", "Cara menurunkan berat badan dalam seminggu?", ""),
    ("di_luar_konteks", "Ceritakan lelucon yang lucu dong", ""),
    ("di_luar_konteks", "Besok cuaca di Bandung hujan nggak?", ""),
    ("di_luar_konteks", "Berapa harga iPhone 15 sekarang?", ""),
    ("di_luar_konteks", "resep nasi goreng", ""),
]


def call(base, key, path, body=None):
    req = urllib.request.Request(base + path, method="POST" if body is not None else "GET",
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"X-Internal-Service-Key": key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--key", default=os.environ.get("INTERNAL_SERVICE_KEY", ""))
    a = ap.parse_args()
    call(a.base, a.key, "/api/v1/rag/search", {"query": "garansi", "top_k": 1})  # pastikan indeks siap
    rows = []
    for grup, q, exp in CASES:
        res = call(a.base, a.key, "/api/v1/rag/search", {"query": q, "top_k": 3, "min_similarity": 0.0})["results"]
        top = res[0] if res else {"section": "", "similarity_score": 0.0}
        benar = (exp in top["section"]) if exp else None
        rows.append({"grup": grup, "pertanyaan": q, "diharapkan": exp, "top1_bagian": top["section"],
                     "top1_skor": top["similarity_score"], "top1_benar": benar})
    diag = call(a.base, a.key, "/api/v1/rag/diagnostics")["data"]
    mode = diag["retrieval_mode"] + ("_hybrid" if diag.get("hybrid") else "")
    print(f"Mode retrieval server: {mode}  (harus 'vector' atau 'vector_hybrid' agar hasilnya bermakna)\n")
    out = ROOT / "ai-engineering/hasil" / f"rag_scores_{mode}.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        tanda = "-" if r["top1_benar"] is None else ("OK " if r["top1_benar"] else "SALAH")
        print(f"{r['grup'][:10]:10s} {tanda:5s} {r['top1_skor']:.3f}  {r['pertanyaan'][:52]:52s} -> {r['top1_bagian'][:34]}")
    print("\nRingkasan skor peringkat-1 (min / maks):")
    for g in ("dalam_konteks", "gaul_typo", "di_luar_konteks"):
        s = [r["top1_skor"] for r in rows if r["grup"] == g]
        ok = [r["top1_benar"] for r in rows if r["grup"] == g and r["top1_benar"] is not None]
        extra = f"  benar {sum(ok)}/{len(ok)}" if ok else ""
        print(f"  {g:16s} {min(s):.3f} / {max(s):.3f}{extra}")
    print("\nTersimpan:", out)


if __name__ == "__main__":
    main()
