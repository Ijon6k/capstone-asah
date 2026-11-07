from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from ..config import settings
from ..core.assistant import process_customer_query
from ..core.models_manager import model_manager

api_router = APIRouter()


class ChatProcessRequest(BaseModel):
    sessionId: str
    message: str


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

