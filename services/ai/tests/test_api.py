"""Kontrak HTTP layanan AI + Swagger/OpenAPI."""
from fastapi.testclient import TestClient

from app.main import app
from conftest import needs_models

H = {"X-Internal-Service-Key": "test-internal-key"}


def test_swagger_dan_openapi_tersedia_dengan_predict_intent():
    with TestClient(app) as c:
        assert c.get("/docs").status_code == 200
        spec = c.get("/openapi.json").json()
    assert "/api/v1/predict-intent" in spec["paths"]
    props = spec["components"]["schemas"]["IntentPredictRequest"]["properties"]["text"]
    assert props["maxLength"] == 1500 and props["minLength"] == 1


def test_tanpa_kunci_internal_ditolak_403():
    with TestClient(app) as c:
        assert c.post("/api/v1/predict-intent", json={"text": "halo"}).status_code == 403
        assert c.post("/api/v1/chat/process", json={"sessionId": "s", "message": "halo"}).status_code == 403


def test_input_tidak_valid_422():
    with TestClient(app) as c:
        assert c.post("/api/v1/predict-intent", json={"text": ""}, headers=H).status_code == 422
        assert c.post("/api/v1/predict-intent", json={"text": "x" * 1501}, headers=H).status_code == 422
        assert c.post("/api/v1/predict-intent", json={}, headers=H).status_code == 422


@needs_models
def test_predict_intent_bentuk_respons():
    with TestClient(app) as c:
        r = c.post("/api/v1/predict-intent", json={"text": "Laptop saya udah selesai belum kak?"}, headers=H)
    d = r.json()["data"]
    assert r.status_code == 200 and d["intent"] == "service_status"
    assert 0 <= d["confidence"] <= 1 and abs(sum(d["probabilities"].values()) - 1) < 1e-3
    assert isinstance(d["above_threshold"], bool)


@needs_models
def test_predict_sentiment_dan_status_model():
    with TestClient(app) as c:
        s = c.post("/api/v1/models/sentiment/predict", json={"text": "Pelayanannya ramah dan cepat, puas"}, headers=H).json()
        st = c.get("/api/v1/models/status", headers=H).json()["data"]
    assert s["data"]["sentiment"] in {"positif", "negatif"}
    assert st["intent_classifier"]["status"] == "READY" and st["sentiment_classifier"]["status"] == "READY"


@needs_models
def test_chat_process_end_to_end_dan_galat_tidak_bocor():
    with TestClient(app) as c:
        ok = c.post("/api/v1/chat/process", json={"sessionId": "s", "message": "Siapa presiden Indonesia?"}, headers=H).json()
        assert ok["data"]["intent"] == "OUT_OF_SCOPE"
        from unittest.mock import patch
        with patch("app.api.router.process_customer_query", side_effect=RuntimeError("rahasia internal")):
            bad = c.post("/api/v1/chat/process", json={"sessionId": "s", "message": "halo"}, headers=H).json()
    assert bad["data"]["degraded"] is True and bad["data"]["errorCode"] == "AI_INTERNAL_ERROR"
    assert "rahasia" not in str(bad)
