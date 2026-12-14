from app.retrieval.rag_engine import RAGEngine

from conftest import ROOT, hashing_embedder

SOP = str(ROOT / "knowledge" / "sop_codeva.md")


def test_index_chromadb_dan_retrieve_bagian_garansi():
    e = RAGEngine(embedder=hashing_embedder, sop_path=SOP)
    assert e.initialize_and_index() is True
    assert e.retrieval_mode == "vector"
    assert e.get_diagnostics()["vector_db"] == "NumPy Cosine (in-memory)"
    hits = e.retrieve("garansi servis berapa hari", top_k=2, min_similarity=0.05)
    assert hits and "Garansi" in hits[0]["section"]
    assert 0.0 <= hits[0]["similarity_score"] <= 1.0


def test_fallback_leksikal_saat_embedding_gagal():
    def offline(_):
        raise RuntimeError("offline")

    e = RAGEngine(embedder=offline, sop_path=SOP)
    assert e.initialize_and_index() is True
    assert e.retrieval_mode == "lexical"
    assert "offline" in (e.get_diagnostics()["last_error"] or "")
    hits = e.retrieve("metode pembayaran qris", top_k=2, min_similarity=0.2)
    assert hits and "Pembayaran" in hits[0]["section"]


def test_query_tak_relevan_atau_kosong_tidak_mengembalikan_apa_apa():
    def offline(_):
        raise RuntimeError("offline")

    e = RAGEngine(embedder=offline, sop_path=SOP)
    assert e.retrieve("   ") == []
    assert e.retrieve("cara membuat nasi goreng", top_k=2, min_similarity=0.2) == []


def test_sop_tidak_ada():
    e = RAGEngine(embedder=hashing_embedder, sop_path="/tidak/ada.md")
    e._resolve_sop_path = lambda: None
    assert e.initialize_and_index() is False
    assert e.retrieve("garansi") == []


# --- Pencarian hibrida + normalisasi pertanyaan gaul/typo ---------------------------------------------

def test_normalisasi_query_gaul_dan_typo():
    e = RAGEngine(embedder=hashing_embedder, sop_path=SOP)
    e.initialize_and_index()
    assert e.normalize_query("gransinya brp lama bang") == "garansi berapa lama"
    assert "thermal" in e.normalize_query("ganti termal paste brp sih")
    assert e.normalize_query("min toko buka jam brp aja") == "toko buka jam berapa aja"
    assert e.normalize_query("???") == "???"  # tidak ada kata -> dikembalikan apa adanya
    # kata biasa di luar kosakata SOP TIDAK boleh "dikoreksi" menjadi kata SOP yang berbeda
    assert e.normalize_query("Siapa presiden Indonesia sekarang?") == "siapa presiden indonesia sekarang"
    assert "seminggu" in e.normalize_query("menurunkan berat badan dalam seminggu")


def test_hybrid_menaikkan_bagian_garansi_untuk_kalimat_typo():
    e = RAGEngine(embedder=hashing_embedder, sop_path=SOP, hybrid=True)
    e.initialize_and_index()
    assert e.get_diagnostics()["hybrid"] is True and e.vector_dim == 256
    for q in ("gransinya brp lama bang", "kmrn gue servis keyboard, garansinya sampe kapan ya?"):
        hits = e.retrieve(q, top_k=3, min_similarity=0.05)
        assert hits and "Garansi" in hits[0]["section"], q
        assert "lexical_score" in hits[0]


def test_hybrid_tidak_mengubah_gerbang_relevansi_vektor():
    # Dokumen & pertanyaan sengaja dibuat berlawanan arah di ruang vektor (similarity = -1):
    # walau kata "garansi" cocok secara leksikal, tidak boleh ada hasil (pertanyaan dianggap tak relevan).
    def anti(texts):
        return [[1.0, 0.0] if t.startswith("###") else [-1.0, 0.0] for t in texts]

    e = RAGEngine(embedder=anti, sop_path=SOP, hybrid=True)
    e.initialize_and_index()
    assert e.retrieve("garansi servis berapa lama", top_k=3, min_similarity=0.2) == []


def test_hybrid_dimatikan_kembali_ke_vektor_murni():
    e = RAGEngine(embedder=hashing_embedder, sop_path=SOP, hybrid=False)
    e.initialize_and_index()
    assert e.get_diagnostics()["hybrid"] is False
    hits = e.retrieve("garansi servis berapa hari", top_k=2, min_similarity=0.05)
    assert hits and "lexical_score" not in hits[0]
