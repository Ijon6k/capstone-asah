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

COPY services/ai/app/ ./app/
COPY models/ /app/models/
COPY knowledge/ /app/knowledge/

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
