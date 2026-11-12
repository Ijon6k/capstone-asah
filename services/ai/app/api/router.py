from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel
from typing import Any, Dict, List, Optional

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
    text: str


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
    except Exception as e:
        # Fallback ramah jika terjadi galat tak terduga, jangan bocorkan stack trace ke klien
        return ChatProcessResponse(
            success=True,
            data={
                "reply": "Halo! Sistem asisten kami sedang menyegarkan sambungan. Kamu bisa mengulang pertanyaan atau ketik '0' untuk langsung mengobrol dengan tim admin Codeva ya.",
                "intent": "GENERAL_FAQ",
                "handoffTriggered": False,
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


@api_router.post("/models/intent/predict")
def predict_intent(
    req: IntentPredictRequest,
    x_internal_service_key: str = Header(None, alias="X-Internal-Service-Key"),
):
    if not x_internal_service_key or x_internal_service_key != settings.INTERNAL_SERVICE_KEY:
        raise HTTPException(
            status_code=403,
            detail="Akses ditolak: Hanya backend internal yang berhak memanggil AI service.",
        )
    result = model_manager.predict_intent(req.text)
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

