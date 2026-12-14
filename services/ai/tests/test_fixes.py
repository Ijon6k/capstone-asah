"""Tes untuk: penolakan model berlabel lain, batas total waktu LLM, gejala vs komplain, teks tanpa klaim data."""
import asyncio
import time
from unittest.mock import AsyncMock, patch

import joblib
import pytest
from sklearn.dummy import DummyClassifier

from app.config import settings
from app.core import assistant
from app.core.models_manager import ModelManager

COMPLAINT_ML = {"success": True, "intent": "complaint", "confidence": 0.9, "probabilities": {}}


def ask(msg, channel="WEBCHAT"):
    with patch.object(assistant.model_manager, "predict_intent", return_value=COMPLAINT_ML):
        return asyncio.run(assistant.process_customer_query("t", msg, channel=channel))


def test_model_dengan_label_lain_ditolak(tmp_path):
    model = DummyClassifier().fit([["a"], ["b"]], ["INFO_SERVICE", "TRACKING"])
    joblib.dump(model, tmp_path / "intent_classifier.joblib")
    manager = ModelManager()
    manager.models_dir = str(tmp_path)
    for _ in range(2):  # panggilan kedua memakai cache
        res = manager.predict_intent("halo")
        assert res["success"] is False and "tidak cocok" in res["error"]


@pytest.mark.parametrize("msg", ["laptop saya lemot banget", "laptopku sering mati sendiri"])
def test_gejala_saja_tidak_dioper_ke_admin(msg):
    r = ask(msg)
    assert r["route"] == "symptom_inquiry" and r["handoffTriggered"] is False


@pytest.mark.parametrize("msg", [
    "laptop saya masih lemot", "abis diservis malah panas", "kok jadi mati terus",
    "servisnya lama banget saya kecewa", "layarnya rusak gara gara teknisi",
])
def test_komplain_layanan_tetap_dioper(msg):
    r = ask(msg)
    assert r["route"] == "complaint" and r["handoffTriggered"] is True


def test_balasan_komplain_whatsapp_tanpa_link():
    r = ask("saya kecewa sama servisnya", channel="WHATSAPP")
    assert "](/" not in r["reply"] and "1x24 jam" in r["reply"]


def test_balasan_jam_ramai_tanpa_angka_karangan():
    reply = assistant._maybe_forecast_reply("kapan toko sepi")["reply"]
    assert "35-40%" not in reply and "15 menit" not in reply and "45–60 menit" in reply


def test_total_waktu_llm_dibatasi():
    async def slow(*args, **kwargs):
        await asyncio.sleep(5)

    with patch.object(settings, "LLM_API_KEY", "dummy"), patch.object(settings, "GEMINI_API_KEY", "dummy"), \
         patch.object(settings, "LLM_BASE_URL", "http://localhost:1/v1"), \
         patch.object(settings, "LLM_TOTAL_TIMEOUT_SECONDS", 0.3), patch("httpx.AsyncClient.post", AsyncMock(side_effect=slow)):
        start = time.monotonic()
        assert asyncio.run(assistant.try_llm_call("t", "garansi berapa lama")) is None
        assert time.monotonic() - start < 3


@pytest.mark.parametrize("msg,intent", [
    ("halo lagi", "GREETING"), ("selamat malam min", "GREETING"), ("halo min mau tanya", "GREETING"),
    ("permisi kak", "GREETING"), ("halo min mau nanya dong", "GREETING"),
    ("makasih ya", "ACKNOWLEDGMENT"), ("oke makasih min", "ACKNOWLEDGMENT"), ("terima kasih banyak kak", "ACKNOWLEDGMENT"),
])
def test_basa_basi_tidak_ditolak(msg, intent):
    r = asyncio.run(assistant.process_customer_query("t", msg))
    assert r["intent"] == intent and r["handoffTriggered"] is False


@pytest.mark.parametrize("msg", ["halo kak, garansi servis berapa lama?", "makasih ya, kalau ganti baterai berapa?",
                                 "halo mau ngobrol sama admin", "selamat malam, laptop saya rusak"])
def test_sapaan_plus_pertanyaan_tetap_ke_model(msg):
    assert assistant.match_greeting_or_thanks(msg.lower()) is None


def test_rag_tidak_menahan_chat_saat_model_embedding_lambat():
    import threading
    from app.retrieval.rag_engine import RAGEngine

    gate = threading.Event()

    def slow_embedder(texts):
        gate.wait(10)
        raise RuntimeError("unduhan gagal")

    eng = RAGEngine(embedder=slow_embedder)
    t = threading.Thread(target=eng.initialize_and_index)
    t.start()
    for _ in range(100):  # tunggu indeks leksikal (cepat)
        if eng.is_indexed:
            break
        time.sleep(0.02)
    start = time.monotonic()
    res = eng.retrieve("garansi servis berapa lama")
    assert time.monotonic() - start < 1 and res and eng.retrieval_mode == "lexical"
    gate.set(); t.join()
    assert eng.retrieval_mode == "lexical"
