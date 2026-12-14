"""Kegagalan layanan generatif (lambat / kuota habis / error) -> pesan jelas, aplikasi tetap menjawab."""
import asyncio
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from app.config import settings
from app.core import assistant
from conftest import needs_models

pytestmark = needs_models


def _resp(status, body="", js=None):
    r = MagicMock()
    r.status_code, r.text = status, body
    r.json.return_value = js or {}
    return r


def ask(msg, post):
    async def go():
        with patch.object(settings, "LLM_API_KEY", "dummy"), patch.object(settings, "LLM_BASE_URL", "https://llm.test/v1"), \
             patch.object(assistant, "call_internal_faq", AsyncMock(return_value=[])), \
             patch("httpx.AsyncClient.post", post):
            return await assistant.process_customer_query("t", msg)
    return asyncio.run(go())


def test_kuota_habis_429_memberi_pesan_jelas_dan_tetap_menjawab_dari_sop():
    post = AsyncMock(return_value=_resp(429, "quota exceeded"))
    r = ask("Garansi servis berlaku berapa lama?", post)
    assert "Kuota layanan AI" in r["reply"] and "30 hari" in r["reply"]
    assert r["degraded"] is True and r["llmUsed"] is False
    assert post.await_count == 1  # tidak mencoba URL kandidat lain saat kuota habis


def test_timeout_memberi_pesan_jelas():
    post = AsyncMock(side_effect=httpx.ReadTimeout("lambat"))
    r = ask("Garansi servis berlaku berapa lama?", post)
    assert "lambat merespons" in r["reply"] and r["degraded"] is True


def test_error_server_500():
    r = ask("Garansi servis berlaku berapa lama?", AsyncMock(return_value=_resp(500, "boom")))
    assert "gangguan" in r["reply"]


def test_llm_sukses_dan_prompt_berisi_aturan_few_shot_dan_konteks_sop():
    ok = _resp(200, js={"choices": [{"message": {"content": "Garansi jasa 30 hari ya!"}}]})
    post = AsyncMock(return_value=ok)
    r = ask("Garansi servis berlaku berapa lama?", post)
    assert r["reply"] == "Garansi jasa 30 hari ya!" and r["llmUsed"] is True and r["degraded"] is False
    system = post.await_args.kwargs["json"]["messages"][0]["content"]
    assert "ATURAN" in system and "Tolak dengan sopan" in system      # penolakan di luar konteks
    assert "CONTOH GAYA JAWABAN" in system and "Pelanggan:" in system  # few-shot
    assert "Garansi" in system                                         # konteks RAG ikut
    assert post.await_args.kwargs["headers"]["Authorization"] == "Bearer dummy"


def test_di_luar_konteks_tidak_pernah_sampai_ke_llm():
    post = AsyncMock()
    r = ask("Siapa presiden Indonesia sekarang?", post)
    assert r["intent"] == "OUT_OF_SCOPE"
    post.assert_not_awaited()
