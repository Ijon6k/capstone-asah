"""Konfigurasi bersama tes layanan AI.

- Menunjuk MODELS_DIR / SOP_PATH ke repo ini (model hasil ai-engineering/train_*.py).
- Mematikan LLM eksternal agar tes deterministik dan tidak butuh jaringan.
- Mengganti embedder RAG dengan embedder hashing deterministik (HANYA untuk tes). Kualitas embedding
  asli (MiniLM) tidak diuji di sini karena modelnya perlu diunduh dari HuggingFace.
"""
import hashlib
import os
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
os.environ.setdefault("MODELS_DIR", str(ROOT / "models"))
os.environ.setdefault("SOP_PATH", str(ROOT / "knowledge" / "sop_codeva.md"))
os.environ["INTERNAL_SERVICE_KEY"] = "test-internal-key"
for _k in ("LLM_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"):
    os.environ[_k] = ""
os.environ["PYTHONWARNINGS"] = "ignore"
sys.path.insert(0, str(ROOT / "services" / "ai"))

MODELS_PRESENT = (ROOT / "models" / "intent_classifier.joblib").exists()
needs_models = pytest.mark.skipif(
    not MODELS_PRESENT,
    reason="models/intent_classifier.joblib tidak ada: jalankan ai-engineering/train_intent.py atau letakkan model dari Google Drive",
)


def hashing_embedder(texts):
    out = []
    for t in texts:
        v = [0.0] * 256
        for w in re.findall(r"\w+", t.lower()):
            v[int(hashlib.md5(w.encode()).hexdigest(), 16) % 256] += 1.0
        out.append(v)
    return out


@pytest.fixture(autouse=True)
def _fast_rag():
    from app.retrieval.rag_engine import rag_engine

    rag_engine.embedder = hashing_embedder
    rag_engine.is_indexed = False
    yield
