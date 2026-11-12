"""Modul Resmi RAG (Retrieval-Augmented Generation) Codeva ServiceHub.

Mengimplementasikan:
1. Markdown Header-based Semantic Chunking.
2. Dense Embedding via FastEmbed (sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2).
3. In-memory Cosine Similarity Vector Retrieval (NumPy Matrix).
4. Top-K Context Augmentation untuk LLM Prompting.
"""

import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional
import numpy as np
from fastembed import TextEmbedding

from ..config import settings


class RAGEngine:
    _instance: Optional["RAGEngine"] = None

    def __init__(self, model_name: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"):
        self.model_name = model_name
        self.embed_model: Optional[TextEmbedding] = None
        self.chunks: List[Dict[str, Any]] = []
        self.embeddings: Optional[np.ndarray] = None
        self.norm_embeddings: Optional[np.ndarray] = None
        self.is_indexed: bool = False
        self.vector_dim: int = 384
        self.last_indexed_at: Optional[str] = None

    @classmethod
    def get_instance(cls) -> "RAGEngine":
        if cls._instance is None:
            cls._instance = cls()
            cls._instance.initialize_and_index()
        return cls._instance

    def _resolve_sop_path(self) -> Optional[Path]:
        candidates = [
            Path(settings.SOP_PATH),
            Path("./knowledge/sop_codeva.md"),
            Path("/app/knowledge/sop_codeva.md"),
            Path("../knowledge/sop_codeva.md"),
            Path("../../knowledge/sop_codeva.md"),
        ]
        for p in candidates:
            if p.exists() and p.is_file():
                return p
        return None

    def _chunk_markdown(self, markdown_text: str) -> List[Dict[str, Any]]:
        """Membagi dokumen markdown berdasarkan header H1, H2, dan H3 secara semantik."""
        chunks = []
        current_header = "Pendahuluan & Gambaran Umum"
        current_body: List[str] = []

        lines = markdown_text.splitlines()
        for line in lines:
            if line.startswith("## ") or line.startswith("### "):
                if current_body:
                    body_text = "\n".join(current_body).strip()
                    if len(body_text) > 25:
                        chunk_id = f"chunk_{len(chunks) + 1:02d}"
                        chunks.append({
                            "chunk_id": chunk_id,
                            "section": current_header,
                            "content": f"### {current_header}\n{body_text}",
                            "char_count": len(body_text),
                        })
                current_header = line.strip("# ").strip()
                current_body = []
            else:
                current_body.append(line)

        # Flush chunk terakhir
        if current_body:
            body_text = "\n".join(current_body).strip()
            if len(body_text) > 25:
                chunk_id = f"chunk_{len(chunks) + 1:02d}"
                chunks.append({
                    "chunk_id": chunk_id,
                    "section": current_header,
                    "content": f"### {current_header}\n{body_text}",
                    "char_count": len(body_text),
                })

        return chunks

    def initialize_and_index(self) -> bool:
        """Memuat model embedding dan mengindeks seluruh potongan dokumen SOP ke memori."""
        sop_file = self._resolve_sop_path()
        if not sop_file:
            print("[RAGEngine] Peringatan: Dokumen sop_codeva.md tidak ditemukan di filesystem.")
            return False

        try:
            start_time = time.time()
            text = sop_file.read_text(encoding="utf-8")
            self.chunks = self._chunk_markdown(text)

            if not self.chunks:
                print("[RAGEngine] Tidak ada chunk yang berhasil diekstrak dari dokumen.")
                return False

            if self.embed_model is None:
                print(f"[RAGEngine] Menginisialisasi TextEmbedding model: {self.model_name}...")
                self.embed_model = TextEmbedding(model_name=self.model_name)

            doc_texts = [c["content"] for c in self.chunks]
            raw_embs = list(self.embed_model.embed(doc_texts))
            self.embeddings = np.array(raw_embs, dtype=np.float32)

            # Normalisasi L2 untuk komputasi Cosine Similarity secepat kilat (dot product murni)
            norms = np.linalg.norm(self.embeddings, axis=1, keepdims=True)
            norms[norms == 0] = 1.0
            self.norm_embeddings = self.embeddings / norms

            self.vector_dim = self.embeddings.shape[1] if self.embeddings.ndim > 1 else 384
            self.is_indexed = True
            self.last_indexed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

            elapsed = round((time.time() - start_time) * 1000, 1)
            print(f"[RAGEngine] Sukses mengindeks {len(self.chunks)} chunk ({self.vector_dim}D) dalam {elapsed} ms.")
            return True
        except Exception as e:
            print(f"[RAGEngine] Galat saat pengindeksan dokumen: {e}")
            self.is_indexed = False
            return False

    def retrieve(self, query: str, top_k: int = 3, min_similarity: float = 0.20) -> List[Dict[str, Any]]:
        """Mencari Top-K potongan dokumen paling relevan menggunakan Cosine Similarity."""
        if not self.is_indexed or self.embed_model is None or self.norm_embeddings is None:
            # Coba re-index sekali lagi jika belum aktif
            if not self.initialize_and_index():
                return []

        try:
            # Embed query
            q_emb = list(self.embed_model.embed([query]))[0]
            q_vec = np.array(q_emb, dtype=np.float32)
            q_norm = np.linalg.norm(q_vec)
            if q_norm == 0:
                return []
            q_norm_vec = q_vec / q_norm

            # Cosine similarity via dot product
            scores = np.dot(self.norm_embeddings, q_norm_vec)

            # Urutkan dari similarity tertinggi
            ranked_indices = np.argsort(scores)[::-1]

            results = []
            for idx in ranked_indices[:top_k]:
                score = float(scores[idx])
                if score >= min_similarity:
                    chunk_data = self.chunks[idx].copy()
                    chunk_data["similarity_score"] = round(score, 4)
                    results.append(chunk_data)

            return results
        except Exception as err:
            print(f"[RAGEngine] Galat saat retrieval query '{query}': {err}")
            return []

    def get_diagnostics(self) -> Dict[str, Any]:
        """Status kesehatan engine RAG untuk transparansi showcase capstone."""
        return {
            "status": "READY" if self.is_indexed else "UNINITIALIZED",
            "model_name": self.model_name,
            "vector_dimension": self.vector_dim,
            "similarity_metric": "Cosine Similarity",
            "total_chunks": len(self.chunks),
            "last_indexed_at": self.last_indexed_at,
            "chunks_summary": [
                {
                    "chunk_id": c["chunk_id"],
                    "section": c["section"],
                    "char_count": c["char_count"],
                }
                for c in self.chunks
            ],
        }


rag_engine = RAGEngine.get_instance()

