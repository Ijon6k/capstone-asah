"""Modul RAG (Retrieval-Augmented Generation) Codeva ServiceHub.

Komponen (checklist Gen AI - Side Quest "sistem RAG"):
  1. Chunking     : dokumen SOP (markdown) dipecah per header H2/H3.
  2. Embedding    : FastEmbed `paraphrase-multilingual-MiniLM-L12-v2` (384 dimensi, mendukung Bahasa Indonesia).
  3. Vector DB    : ChromaDB (cosine). Default in-memory dan di-index ulang tiap service start,
                    sehingga mengedit knowledge/sop_codeva.md cukup restart container (tanpa rebuild image).
                    Isi CHROMA_PATH untuk penyimpanan persisten.
  4. Generation   : dilakukan di core/assistant.py (LLM API proprietary) memakai konteks hasil retrieve().

Ketahanan: bila model embedding tidak dapat dimuat (mis. container offline, unduhan gagal),
engine otomatis memakai pencarian leksikal TF-IDF agar chatbot tetap bisa menjawab dari SOP.
Mode aktif terlihat di get_diagnostics()["retrieval_mode"].

Inisialisasi bersifat LAZY (dilakukan saat pertama kali dipakai / saat warm-up), bukan saat import.
"""
import difflib
import re
import threading
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import numpy as np

from ..config import settings

Embedder = Callable[[List[str]], List[List[float]]]

# --- Normalisasi pertanyaan untuk RETRIEVAL (terpisah dari ml/preprocessing.py milik model intent,
#     agar model intent yang sudah dilatih tidak berubah perilakunya).
_QUERY_SLANG = {
    "brp": "berapa", "berapaan": "berapa", "kmrn": "kemarin", "sampe": "sampai", "dmn": "dimana",
    "gimana": "bagaimana", "gmn": "bagaimana", "ga": "tidak", "gak": "tidak", "nggak": "tidak", "ngga": "tidak",
    "tdk": "tidak", "utk": "untuk", "bs": "bisa", "yg": "yang", "sm": "sama", "udh": "sudah", "sdh": "sudah",
    "blm": "belum", "bgt": "banget", "dtg": "datang", "hr": "hari", "jg": "juga", "trs": "terus", "lg": "lagi",
    "klo": "kalau", "kalo": "kalau", "gue": "saya", "gw": "saya", "gua": "saya", "lu": "kamu", "ongkos": "biaya",
    "pake": "pakai", "kpn": "kapan",
}
_QUERY_FILLER = {"bang", "kak", "min", "sih", "dong", "nih", "deh", "ntu", "ya", "yah", "nya"}
_TITLE_STOP = {"dan", "yang", "di", "ke", "untuk", "kebijakan", "prosedur", "layanan", "servis", "jasa",
               "pengerjaan", "estimasi", "diterima", "pelanggan", "penanganan", "klaim"}
_RRF_K = 60


class FastEmbedEmbedder:
    """Pembungkus FastEmbed; model baru diunduh/dimuat saat pertama kali dipanggil."""

    def __init__(self, model_name: str):
        self.model_name = model_name
        self._model = None

    def __call__(self, texts: List[str]) -> List[List[float]]:
        if self._model is None:
            from fastembed import TextEmbedding  # impor di sini agar service tetap start tanpa fastembed

            self._model = TextEmbedding(model_name=self.model_name)
        return [list(map(float, v)) for v in self._model.embed(texts)]


class RAGEngine:
    _instance: Optional["RAGEngine"] = None
    COLLECTION = "sop_codeva"

    def __init__(self, model_name: Optional[str] = None, embedder: Optional[Embedder] = None,
                 sop_path: Optional[str] = None, hybrid: Optional[bool] = None):
        self.model_name = model_name or settings.EMBEDDING_MODEL
        self.embedder: Embedder = embedder or FastEmbedEmbedder(self.model_name)
        self._sop_path_override = sop_path
        self.hybrid: bool = settings.RAG_HYBRID if hybrid is None else bool(hybrid)
        self._vocab: set = set()
        self._title_tokens: List[set] = []
        self.chunks: List[Dict[str, Any]] = []
        self.is_indexed: bool = False
        self.retrieval_mode: str = "uninitialized"  # "vector" | "lexical" | "uninitialized"
        self.vector_dim: int = 0
        self.last_indexed_at: Optional[str] = None
        self.last_error: Optional[str] = None
        self._collection = None
        self._tfidf = None
        self._tfidf_matrix = None
        self._lock = threading.RLock()

    @classmethod
    def get_instance(cls) -> "RAGEngine":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    # ------------------------------------------------------------------ dokumen
    def _resolve_sop_path(self) -> Optional[Path]:
        candidates = [
            Path(self._sop_path_override) if self._sop_path_override else None,
            Path(settings.SOP_PATH),
            Path("./knowledge/sop_codeva.md"),
            Path("/app/knowledge/sop_codeva.md"),
            Path("../knowledge/sop_codeva.md"),
            Path("../../knowledge/sop_codeva.md"),
        ]
        for p in candidates:
            if p is not None and p.exists() and p.is_file():
                return p
        return None

    def _chunk_markdown(self, markdown_text: str) -> List[Dict[str, Any]]:
        """Membagi dokumen markdown berdasarkan header H2 dan H3."""
        chunks: List[Dict[str, Any]] = []
        current_header = "Pendahuluan & Gambaran Umum"
        current_body: List[str] = []

        def flush() -> None:
            body_text = "\n".join(current_body).strip()
            if len(body_text) > 25:
                chunks.append({
                    "chunk_id": f"chunk_{len(chunks) + 1:02d}",
                    "section": current_header,
                    "content": f"### {current_header}\n{body_text}",
                    "char_count": len(body_text),
                })

        for line in markdown_text.splitlines():
            if line.startswith("## ") or line.startswith("### "):
                flush()
                current_header = line.strip("# ").strip()
                current_body = []
            else:
                current_body.append(line)
        flush()
        return chunks

    # ------------------------------------------------------------------ indexing
    def initialize_and_index(self) -> bool:
        """Dipanggil saat warm-up. Indeks leksikal dibuat dulu (cepat) sehingga chat langsung bisa dilayani;
        model embedding (bisa lama diunduh) dimuat SETELAH itu tanpa menahan request."""
        with self._lock:
            if not self.is_indexed and not self._prepare_lexical_locked():
                return False
        self._try_enable_vectors()
        return True

    def _prepare_lexical_locked(self) -> bool:
        sop_file = self._resolve_sop_path()
        if not sop_file:
            self.last_error = "sop_codeva.md tidak ditemukan"
            print(f"[RAGEngine] Peringatan: {self.last_error}")
            return False

        start = time.time()
        self.chunks = self._chunk_markdown(sop_file.read_text(encoding="utf-8"))
        if not self.chunks:
            self.last_error = "tidak ada chunk yang dapat diekstrak dari SOP"
            return False

        self.last_error = None
        self._vocab = set(re.findall(r"[a-z]{4,}", " ".join(c["content"].lower() for c in self.chunks)))
        self._title_tokens = [self._title_set(c["section"]) for c in self.chunks]
        self._index_lexical()
        self._collection = None
        self.vector_dim = 0
        self.retrieval_mode = "lexical"
        self.is_indexed = True
        self.last_indexed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        print(f"[RAGEngine] {len(self.chunks)} chunk diindeks (leksikal), {round((time.time() - start) * 1000)} ms.")
        return True

    def _try_enable_vectors(self) -> None:
        """Membuat indeks vektor; bila gagal, mode leksikal tetap dipakai."""
        start = time.time()
        try:
            col, dim = self._build_vector_collection()
        except Exception as err:  # unduhan model gagal, chromadb error, dsb.
            self.last_error = f"{type(err).__name__}: {err}"
            print(f"[RAGEngine] Embedding/ChromaDB gagal ({self.last_error}). Tetap memakai pencarian leksikal TF-IDF.")
            return
        with self._lock:
            self._collection, self.vector_dim, self.retrieval_mode = col, dim, "vector"
        print(f"[RAGEngine] Indeks vektor aktif ({dim} dimensi), {round((time.time() - start) * 1000)} ms.")

    def _build_vector_collection(self):
        import chromadb

        client = chromadb.PersistentClient(path=settings.CHROMA_PATH) if settings.CHROMA_PATH \
            else chromadb.EphemeralClient()
        try:
            client.delete_collection(self.COLLECTION)
        except Exception:
            pass
        col = client.create_collection(self.COLLECTION, metadata={"hnsw:space": "cosine"})
        docs = [c["content"] for c in self.chunks]
        embs = self.embedder(docs)
        col.add(
            ids=[c["chunk_id"] for c in self.chunks],
            documents=docs,
            embeddings=embs,  # embedding dihitung sendiri; Chroma tidak memakai embedding default-nya
            metadatas=[{"section": c["section"], "char_count": c["char_count"]} for c in self.chunks],
        )
        return col, len(embs[0])

    def _index_lexical(self) -> None:
        from sklearn.feature_extraction.text import TfidfVectorizer

        self._tfidf = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)
        self._tfidf_matrix = self._tfidf.fit_transform([c["content"].lower() for c in self.chunks])

    # ------------------------------------------------------------------ normalisasi pertanyaan
    @staticmethod
    def _title_set(section: str) -> set:
        toks = re.findall(r"[a-z]{3,}", section.lower())
        return {t for t in toks if t not in _TITLE_STOP}

    def normalize_query(self, query: str) -> str:
        """Pertanyaan gaul/singkatan/typo -> bentuk baku, dengan koreksi terbatas terhadap kosakata SOP."""
        toks = re.sub(r"[^a-z0-9\s]", " ", query.lower()).split()
        out: List[str] = []
        for tok in toks:
            if tok in _QUERY_FILLER:
                continue
            tok = _QUERY_SLANG.get(tok, tok)
            if tok.endswith("nya") and len(tok) - 3 >= 4:
                tok = tok[:-3]  # garansinya -> garansi, tokonya -> toko
            if len(tok) >= 5 and tok not in self._vocab:
                near = difflib.get_close_matches(tok, self._vocab, n=1, cutoff=0.85)
                # Hanya koreksi yang menambah huruf (gransi -> garansi, termal -> thermal) dan huruf awal sama.
                # Menolak koreksi yang memendekkan kata biasa (siapa -> siap, seminggu -> minggu).
                if near and len(near[0]) >= len(tok) and near[0][0] == tok[0]:
                    tok = near[0]
            out.append(tok)
        return " ".join(out) if out else query

    # ------------------------------------------------------------------ retrieval
    def retrieve(self, query: str, top_k: int = 3, min_similarity: float = 0.20) -> List[Dict[str, Any]]:
        """Top-K potongan SOP paling relevan (skor = cosine similarity)."""
        if not query or not query.strip():
            return []
        if not self.is_indexed:
            # Tanpa warm-up (mis. dipanggil langsung di tes): inisialisasi penuh di sini.
            if not self.initialize_and_index():
                return []
        try:
            if self.hybrid:
                query = self.normalize_query(query)
            if self.retrieval_mode == "vector" and self._collection is not None:
                if self.hybrid and self._tfidf is not None:
                    return self._retrieve_hybrid(query, top_k, min_similarity)
                return self._retrieve_vector(query, top_k, min_similarity)
            return self._retrieve_lexical(query, top_k, min_similarity)
        except Exception as err:
            print(f"[RAGEngine] Galat saat retrieval '{query[:60]}': {err}")
            return []

    def _retrieve_vector(self, query: str, top_k: int, min_similarity: float) -> List[Dict[str, Any]]:
        q = self.embedder([query])[0]
        res = self._collection.query(query_embeddings=[q], n_results=min(top_k, len(self.chunks)))
        by_id = {c["chunk_id"]: c for c in self.chunks}
        out: List[Dict[str, Any]] = []
        for cid, dist in zip(res["ids"][0], res["distances"][0]):
            sim = 1.0 - float(dist)  # ruang cosine di Chroma: jarak = 1 - similarity
            if sim >= min_similarity:
                item = dict(by_id[cid])
                item["similarity_score"] = round(sim, 4)
                out.append(item)
        return out

    def _retrieve_hybrid(self, query: str, top_k: int, min_similarity: float) -> List[Dict[str, Any]]:
        """Fusi peringkat (RRF) dari tiga sinyal: kemiripan vektor, TF-IDF huruf, dan kecocokan kata di judul bagian.

        Gerbang relevansi tetap memakai skor VEKTOR (>= min_similarity): pertanyaan di luar konteks tidak
        mendapat hasil hanya karena kebetulan cocok secara leksikal. Fusi hanya mengubah URUTAN kandidat.
        """
        q = self.embedder([query])[0]
        res = self._collection.query(query_embeddings=[q], n_results=len(self.chunks))
        idx_by_id = {c["chunk_id"]: i for i, c in enumerate(self.chunks)}
        dense = {}
        for cid, dist in zip(res["ids"][0], res["distances"][0]):
            sim = 1.0 - float(dist)
            if sim >= min_similarity:
                dense[idx_by_id[cid]] = sim
        if not dense:
            return []
        lex_all = (self._tfidf_matrix @ self._tfidf.transform([query.lower()]).T).toarray().ravel()
        qset = set(re.findall(r"[a-z]{3,}", query.lower()))
        title_hits = {i: len(qset & self._title_tokens[i]) for i in dense}
        best_title = max(title_hits.values())
        fused = {i: 0.0 for i in dense}
        for rank, i in enumerate(sorted(dense, key=lambda k: -dense[k]), start=1):
            fused[i] += 1.0 / (_RRF_K + rank)
        for rank, i in enumerate(sorted((k for k in dense if lex_all[k] > 0), key=lambda k: -lex_all[k]), start=1):
            fused[i] += 1.0 / (_RRF_K + rank)
        if best_title > 0:
            for i, n in title_hits.items():
                if n == best_title:
                    fused[i] += 1.0 / (_RRF_K + 1)
        out: List[Dict[str, Any]] = []
        for i in sorted(dense, key=lambda k: (-fused[k], -dense[k]))[:top_k]:
            item = dict(self.chunks[i])
            item["similarity_score"] = round(dense[i], 4)
            item["lexical_score"] = round(float(lex_all[i]), 4)
            out.append(item)
        return out

    def _retrieve_lexical(self, query: str, top_k: int, min_similarity: float) -> List[Dict[str, Any]]:
        qv = self._tfidf.transform([query.lower()])
        scores = (self._tfidf_matrix @ qv.T).toarray().ravel()
        # skala skor TF-IDF lebih kecil daripada embedding; ambang diturunkan agar tetap berguna
        floor = min(min_similarity, 0.12)
        out: List[Dict[str, Any]] = []
        for idx in np.argsort(scores)[::-1][:top_k]:
            if scores[idx] >= floor:
                item = dict(self.chunks[idx])
                item["similarity_score"] = round(float(scores[idx]), 4)
                out.append(item)
        return out

    def get_diagnostics(self) -> Dict[str, Any]:
        return {
            "status": "READY" if self.is_indexed else "UNINITIALIZED",
            "retrieval_mode": self.retrieval_mode,
            "hybrid": self.hybrid,
            "vector_db": "ChromaDB" if self.retrieval_mode == "vector" else
                         ("TF-IDF (fallback leksikal)" if self.retrieval_mode == "lexical" else None),
            "model_name": self.model_name,
            "vector_dimension": self.vector_dim,
            "similarity_metric": "Cosine Similarity",
            "total_chunks": len(self.chunks),
            "last_indexed_at": self.last_indexed_at,
            "last_error": self.last_error,
            "chunks_summary": [
                {"chunk_id": c["chunk_id"], "section": c["section"], "char_count": c["char_count"]}
                for c in self.chunks
            ],
        }


rag_engine = RAGEngine.get_instance()
