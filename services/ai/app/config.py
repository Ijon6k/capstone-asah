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


settings = Settings()
