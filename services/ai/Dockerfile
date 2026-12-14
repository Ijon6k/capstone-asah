# Containerfile for FastAPI AI Service
# Build from repository root:
#   docker build -f services/ai/Dockerfile -t codeva-ai:latest .
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PORT=8000

COPY services/ai/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Model embedding RAG diunduh SEKALI saat build, agar container tidak mengunduhnya tiap kali start.
# Kalau unduhan gagal, build tetap lanjut; service memakai pencarian leksikal dan mencoba mengunduh saat start.
ENV FASTEMBED_CACHE_PATH=/app/.fastembed_cache
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2')" \
    || echo "PERINGATAN: model embedding gagal diunduh saat build"

COPY services/ai/app/ ./app/
COPY models/ /app/models/
COPY knowledge/ /app/knowledge/

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
