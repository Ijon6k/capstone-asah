import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.router import api_router
from .config import settings
from .retrieval.rag_engine import rag_engine


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Warm-up RAG di background agar service langsung siap menerima request (unduh model embedding bisa lama).
    # Jika belum selesai saat ada request, retrieve() menunggu lock inisialisasi.
    task = asyncio.create_task(asyncio.to_thread(rag_engine.initialize_and_index))
    yield
    task.cancel()


app = FastAPI(
    title="Codeva ServiceHub AI Service",
    description="Microservice pemrosesan bahasa alami, RAG, dan tool calling untuk Codeva ServiceHub",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router, prefix="")


@app.get("/")
def root():
    return {
        "service": "codeva-servicehub-ai",
        "status": "ready",
        "version": "1.0.0",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=settings.PORT, reload=False)
