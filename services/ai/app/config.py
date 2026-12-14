import os
from pydantic import BaseModel


class Settings(BaseModel):
    PORT: int = int(os.getenv("PORT", "8000"))
    INTERNAL_SERVICE_KEY: str = os.getenv("INTERNAL_SERVICE_KEY", "secret_internal_key_change_me")
    BACKEND_API_URL: str = os.getenv("BACKEND_API_URL", "http://codeva_api:4000")
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "openai_compatible")
    LLM_BASE_URL: str = os.getenv("LLM_BASE_URL", os.getenv("OPENAI_API_BASE_URL", "http://localhost:20128/v1"))
    LLM_API_KEY: str = os.getenv("LLM_API_KEY", os.getenv("OPENAI_API_KEY", ""))
    LLM_MODEL: str = os.getenv("LLM_MODEL", "ag/gemini-3.8-flash")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

    # Production Model Artifacts & Knowledge Base
    MODELS_DIR: str = os.getenv("MODELS_DIR", "/app/models")
    INTENT_MODEL_PATH: str = os.getenv("INTENT_MODEL_PATH", "/app/models/intent_classifier.joblib")
    DURATION_MODEL_PATH: str = os.getenv("DURATION_MODEL_PATH", "/app/models/service_duration_model.joblib")
    DEMAND_MODEL_PATH: str = os.getenv("DEMAND_MODEL_PATH", "/app/models/service_demand_model.joblib")
    SPAREPART_MODEL_PATH: str = os.getenv("SPAREPART_MODEL_PATH", "/app/models/sparepart_demand_model.joblib")
    SOP_PATH: str = os.getenv("SOP_PATH", "/app/knowledge/sop_codeva.md")
    SENTIMENT_MODEL_PATH: str = os.getenv("SENTIMENT_MODEL_PATH", "/app/models/sentiment_classifier.joblib")

    # --- Routing intent (model AE) ---
    # Prediksi dengan confidence di bawah ambang ini TIDAK dipercaya penuh: dialihkan ke RAG/LLM atau
    # pertanyaan klarifikasi. Nilai default 0.55 berasal dari analisis OOF data train
    # (ai-engineering/hasil/intent_threshold_oof.csv); bisa dioverride lewat env.
    INTENT_CONFIDENCE_THRESHOLD: float = float(os.getenv("INTENT_CONFIDENCE_THRESHOLD", "0.55"))

    # --- Batas input & ketahanan layanan ---
    MAX_MESSAGE_CHARS: int = int(os.getenv("MAX_MESSAGE_CHARS", "1500"))
    LLM_TIMEOUT_SECONDS: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "15"))
    # Batas TOTAL semua percobaan LLM (URL kandidat + cadangan Gemini). Harus di bawah timeout WhatsApp
    # backend (25 detik), menyisakan waktu untuk FAQ database (maks. 4 detik).
    LLM_TOTAL_TIMEOUT_SECONDS: float = float(os.getenv("LLM_TOTAL_TIMEOUT_SECONDS", "18"))
    RAG_MIN_SIMILARITY: float = float(os.getenv("RAG_MIN_SIMILARITY", "0.20"))
    RAG_TOP_K: int = int(os.getenv("RAG_TOP_K", "3"))
    # Pencarian hibrida (vektor + kata/huruf TF-IDF + judul bagian) dan normalisasi pertanyaan gaul/typo.
    # Set RAG_HYBRID=0 untuk kembali ke pencarian vektor murni (pembanding A/B).
    RAG_HYBRID: bool = os.getenv("RAG_HYBRID", "1").strip().lower() not in ("0", "false", "no", "off")
    EMBEDDING_MODEL: str = os.getenv(
        "EMBEDDING_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    )
    # Kosong = ChromaDB in-memory (di-index ulang tiap start, SOP kecil). Isi path untuk persisten.
    CHROMA_PATH: str = os.getenv("CHROMA_PATH", "")


settings = Settings()
