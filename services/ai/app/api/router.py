import logging

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

logger = logging.getLogger("codeva.ai")

from ..config import settings
from ..core.assistant import process_customer_query, run_shop_assistant_chat
from ..core.models_manager import model_manager
from ..retrieval.rag_engine import rag_engine

api_router = APIRouter()


class ChatProcessRequest(BaseModel):
    sessionId: str
    message: str
    channel: Optional[str] = "WEBCHAT"


class ChatProcessResponse(BaseModel):
    success: bool
    data: dict


class IntentPredictRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500, description="Teks pesan pelanggan (maks. 1500 karakter).",
                      examples=["Laptop saya udah selesai belum kak?"])


class IntentPredictData(BaseModel):
    success: bool
    text: Optional[str] = None
    intent: str = Field(..., examples=["service_status"],
                        description="Salah satu: service_status, service_information, technician_availability, complaint, other")
    confidence: float = Field(..., ge=0, le=1, examples=[0.91], description="Probabilitas terkalibrasi kelas terpilih")
    probabilities: Dict[str, float] = {}
    classes: List[str] = []
    inference_time_ms: float = 0
    above_threshold: Optional[bool] = Field(None, description="True jika confidence >= INTENT_CONFIDENCE_THRESHOLD")
    error: Optional[str] = None


class IntentPredictResponse(BaseModel):
    success: bool
    data: IntentPredictData


class SentimentPredictRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500, examples=["Servisnya lama banget, kecewa"])


@api_router.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "codeva-servicehub-ai",
        "has_openai_key": bool(settings.OPENAI_API_KEY or settings.LLM_API_KEY),
        "has_gemini_key": bool(settings.GEMINI_API_KEY),
        "llm_provider": settings.LLM_PROVIDER,
        "llm_model": settings.LLM_MODEL,
        "llm_base_url": settings.LLM_BASE_URL,
    }


@api_router.post("/chat/process", response_model=ChatProcessResponse)
async def process_chat(
    req: ChatProcessRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    # Validasi komunikasi internal
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )

    try:
        result = await process_customer_query(
            session_id=req.sessionId,
            message=req.message,
            channel=req.channel or "WEBCHAT",
        )
        return ChatProcessResponse(success=True, data=result)
    except Exception:
        # Galat dicatat lengkap di log server (bukan disenyapkan), tetapi klien hanya menerima pesan ramah
        # tanpa stack trace. Flag `degraded` + `errorCode` memberi tahu backend bahwa ini bukan jawaban normal.
        logger.exception("Galat tak terduga saat memproses chat (session=%s)", req.sessionId)
        return ChatProcessResponse(
            success=True,
            data={
                "reply": "Halo! Sistem asisten kami sedang menyegarkan sambungan. Kamu bisa mengulang pertanyaan atau ketik '0' untuk langsung mengobrol dengan tim admin Codeva ya.",
                "intent": "GENERAL_FAQ",
                "handoffTriggered": False,
                "degraded": True,
                "errorCode": "AI_INTERNAL_ERROR",
            },
        )


@api_router.get("/models/status")
def get_models_status(
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )
    return {"success": True, "data": model_manager.get_all_status()}


def _check_internal_key(x_internal_service_key: Optional[str]) -> None:
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )


@api_router.post(
    "/predict-intent",
    response_model=IntentPredictResponse,
    summary="Klasifikasi maksud (intent) pesan pelanggan",
    description=(
        "Mengklasifikasikan pesan ke 5 intent: `service_status`, `service_information`, "
        "`technician_availability`, `complaint`, `other`. `confidence` adalah probabilitas terkalibrasi; "
        "di bawah `INTENT_CONFIDENCE_THRESHOLD` (default 0.55) chatbot tidak memercayai label ini.\n\n"
        "Wajib header `X-Internal-Service-Key`.\n\n"
        "Kode error: `403` kunci internal salah/hilang, `422` body tidak valid (teks kosong atau > 1500 karakter)."
    ),
)
@api_router.post("/models/intent/predict", response_model=IntentPredictResponse, include_in_schema=False)
def predict_intent(
    req: IntentPredictRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    _check_internal_key(x_internal_service_key)
    result = model_manager.predict_intent(req.text)
    if result.get("success"):
        result["above_threshold"] = result.get("confidence", 0.0) >= settings.INTENT_CONFIDENCE_THRESHOLD
    return {"success": result.get("success", False), "data": result}


@api_router.post(
    "/models/sentiment/predict",
    summary="Klasifikasi sentimen teks (positif / negatif) - model eksperimental",
    description="Dilatih pada data sintetis tulisan tangan; gunakan sebagai indikator tambahan, bukan keputusan utama.",
)
def predict_sentiment(
    req: SentimentPredictRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    _check_internal_key(x_internal_service_key)
    result = model_manager.predict_sentiment(req.text)
    return {"success": result.get("success", False), "data": result}


class RagSearchRequest(BaseModel):
    query: str
    top_k: Optional[int] = 3
    min_similarity: Optional[float] = 0.20


@api_router.get("/rag/diagnostics")
def get_rag_diagnostics(
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )
    return {"success": True, "data": rag_engine.get_diagnostics()}


@api_router.post("/rag/search")
def search_rag(
    req: RagSearchRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )
    results = rag_engine.retrieve(req.query, top_k=req.top_k or 3, min_similarity=req.min_similarity or 0.20)
    return {
        "success": True,
        "query": req.query,
        "total_retrieved": len(results),
        "embedding_model": rag_engine.model_name,
        "results": results,
    }


class ShopAssistantChatRequest(BaseModel):
    messages: List[Dict[str, Any]]
    tools: List[Dict[str, Any]] = []
    role: str = "admin"


@api_router.post("/shop-assistant/chat")
async def shop_assistant_chat(
    req: ShopAssistantChatRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )
    data = await run_shop_assistant_chat(
        messages=req.messages,
        tools=req.tools,
        role=req.role,
    )
    return {"success": True, "data": data}

