import asyncio
import contextvars
import datetime
import json
import re
import time
from typing import Any, Dict, List, Optional
import httpx

from ..config import settings
from ..retrieval.knowledge import find_knowledge_answer, load_sop_markdown
from ..retrieval.rag_engine import rag_engine
from .models_manager import model_manager
from .prompts import build_system_prompt


def get_jakarta_date_offset(days_ahead: int = 0) -> str:
    """Mengembalikan tanggal YYYY-MM-DD dengan offset hari dari hari ini."""
    now_utc = datetime.datetime.now(datetime.timezone.utc)
    # Tambah offset +7 jam untuk WIB
    wib_now = now_utc + datetime.timedelta(hours=7, days=days_ahead)
    return wib_now.strftime("%Y-%m-%d")


async def call_internal_availability(date_str: str, category_code: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Tool backend: mencari ketersediaan teknisi nyata dari database PostgreSQL."""
    try:
        url = f"{settings.BACKEND_API_URL}/api/v1/internal/availability?date={date_str}"
        if category_code:
            url += f"&categoryCode={category_code}"
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.get(url, headers={"X-Internal-Service-Key": settings.INTERNAL_SERVICE_KEY})
            if res.status_code == 200:
                return res.json().get("data", {})
    except Exception as e:
        print(f"[AI Tool Error] availability check failed: {e}")
    return None


async def call_internal_service_lookup(service_number: str) -> Optional[Dict[str, Any]]:
    """Tool backend: mencari status nota servis pelanggan."""
    try:
        url = f"{settings.BACKEND_API_URL}/api/v1/internal/services/{service_number}"
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.get(url, headers={"X-Internal-Service-Key": settings.INTERNAL_SERVICE_KEY})
            if res.status_code == 200:
                return res.json().get("data", {})
    except Exception as e:
        print(f"[AI Tool Error] service lookup failed: {e}")
    return None


async def call_internal_faq(query_text: str) -> List[Dict[str, Any]]:
    """Tool backend: mencari FAQ resmi dari database."""
    try:
        url = f"{settings.BACKEND_API_URL}/api/v1/internal/faq?query={query_text}"
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.get(url, headers={"X-Internal-Service-Key": settings.INTERNAL_SERVICE_KEY})
            if res.status_code == 200:
                return res.json().get("data", [])
    except Exception as e:
        print(f"[AI Tool Error] faq query failed: {e}")
    return []


def format_reply_for_channel(reply: str, channel: str = "WEBCHAT") -> str:
    """Menyesuaikan format markdown web ke gaya WhatsApp bila channel == WHATSAPP."""
    if str(channel or "WEBCHAT").upper() != "WHATSAPP":
        return reply

    # Hilangkan action link relatif web ([Label](/path) -> Label)
    cleaned = re.sub(r"\[([^\]]+)\]\(\/[a-zA-Z0-9_\-\/]*\)", r"\1", reply)
    # Ubah Markdown bold (**teks**) menjadi WhatsApp bold (*teks*)
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"*\1*", cleaned)
    return cleaned


_LLM_FAILURE: contextvars.ContextVar = contextvars.ContextVar("llm_failure", default=None)

_LLM_NOTES = {
    "timeout": "Asisten AI sedang lambat merespons, jadi jawaban ini aku ambil langsung dari panduan resmi Codeva.",
    "quota": "Kuota layanan AI sedang habis, jadi jawaban ini aku ambil langsung dari panduan resmi Codeva.",
    "error": "Layanan AI sedang mengalami gangguan, jadi jawaban ini aku ambil langsung dari panduan resmi Codeva.",
}


def llm_failure_note(channel: str = "WEBCHAT") -> str:
    """Pesan jelas untuk pengguna bila LLM gagal/lambat/kena kuota. Kosong jika LLM tidak bermasalah."""
    reason = _LLM_FAILURE.get()
    if not reason:
        return ""
    text = _LLM_NOTES.get(reason, _LLM_NOTES["error"])
    return f"\n\n_{text}_" if str(channel or "").upper() == "WHATSAPP" else f"\n\n*{text}*"


def _is_quota_error(status: int, body: str) -> bool:
    b = (body or "").lower()
    return status == 429 or "quota" in b or "rate limit" in b or "resource_exhausted" in b


async def try_llm_call(
    session_id: str,
    message: str,
    classified_intent: Optional[str] = None,
    channel: str = "WEBCHAT",
) -> Optional[Dict[str, Any]]:
    """Memanggil LLM (OpenAI-compatible atau Gemini) dengan prompt terstruktur + konteks RAG.

    Mengembalikan None bila LLM tidak dikonfigurasi atau gagal. Penyebab kegagalan (timeout / kuota / error)
    dicatat di ContextVar agar pemanggil dapat memberi pesan yang jelas ke pelanggan (llm_failure_note)."""
    _LLM_FAILURE.set(None)
    api_key = settings.LLM_API_KEY or settings.OPENAI_API_KEY
    base_url = settings.LLM_BASE_URL
    resolved_intent = classified_intent or "LLM_GENERATED"
    is_whatsapp = str(channel or "WEBCHAT").upper() == "WHATSAPP"

    retrieved_chunks = rag_engine.retrieve(message, top_k=settings.RAG_TOP_K, min_similarity=settings.RAG_MIN_SIMILARITY)
    if retrieved_chunks:
        rag_context = "\n\n".join(
            f"--- [{c['section']} | relevansi {c['similarity_score']}] ---\n{c['content']}" for c in retrieved_chunks
        )
    else:
        sop_doc = load_sop_markdown()
        rag_context = f"(Ringkasan SOP)\n{sop_doc[:1200]}" if sop_doc else ""
    system_instruction = build_system_prompt(rag_context, is_whatsapp=is_whatsapp, intent_hint=classified_intent or "")

    deadline = time.monotonic() + settings.LLM_TOTAL_TIMEOUT_SECONDS

    if api_key and base_url:
        payload = {
            "model": settings.LLM_MODEL,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": message},
            ],
            "temperature": 0.2,
            "max_tokens": 1200,
            "stream": False,
        }
        # Field "reasoning" bukan bagian API OpenAI standar; Gemini menolaknya (400), jadi hanya dikirim ke provider lain.
        if "googleapis.com" not in str(base_url):
            payload["reasoning"] = {"effort": "none"}
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://codeva.id",
            "X-Title": "Codeva ServiceHub",
        }

        clean_base = base_url.rstrip("/")
        candidates = [clean_base]
        if "localhost" in clean_base or "127.0.0.1" in clean_base:
            candidates.append(
                clean_base.replace("localhost", "host.docker.internal").replace("127.0.0.1", "host.docker.internal")
            )
            candidates.append(
                clean_base.replace("localhost", "host.containers.internal").replace("127.0.0.1", "host.containers.internal")
            )

        for candidate_url in candidates:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            budget = min(settings.LLM_TIMEOUT_SECONDS, remaining)
            endpoint = f"{candidate_url}/chat/completions"
            try:
                async with httpx.AsyncClient(timeout=budget) as client:
                    resp = await asyncio.wait_for(client.post(endpoint, json=payload, headers=headers), budget)
                    if resp.status_code == 200:
                        data = resp.json()
                        choices = data.get("choices", [])
                        if choices:
                            reply_text = ((choices[0].get("message") or {}).get("content") or "").strip()
                            if reply_text:
                                return {"reply": reply_text, "intent": resolved_intent, "handoffTriggered": False}
                        _LLM_FAILURE.set("error")
                    else:
                        print(f"[LLM API Error] {endpoint} Status {resp.status_code}: {resp.text[:200]}")
                        _LLM_FAILURE.set("quota" if _is_quota_error(resp.status_code, resp.text) else "error")
                        if _LLM_FAILURE.get() == "quota":
                            break  # kuota habis: kandidat URL lain tidak akan membantu
            except (httpx.TimeoutException, asyncio.TimeoutError) as err:
                print(f"[LLM Timeout] {endpoint}: {err}")
                _LLM_FAILURE.set("timeout")
            except Exception as err:
                print(f"[LLM Call Attempt Failed] {endpoint}: {err}")
                _LLM_FAILURE.set("error")

    # Fallback jika GEMINI_API_KEY Google langsung tersedia
    gemini_budget = min(settings.LLM_TIMEOUT_SECONDS, 10.0, deadline - time.monotonic())
    if settings.GEMINI_API_KEY and gemini_budget > 0:
        gemini_url = (
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent"
        )
        gemini_payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": f"Konteks sistem: {system_instruction}\n\nPesan pelanggan: {message}"}],
                }
            ],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 400},
        }
        try:
            async with httpx.AsyncClient(timeout=gemini_budget) as client:
                resp = await asyncio.wait_for(
                    client.post(gemini_url, json=gemini_payload, headers={"x-goog-api-key": settings.GEMINI_API_KEY}),
                    gemini_budget,
                )
                if resp.status_code == 200:
                    candidates_g = resp.json().get("candidates", [])
                    if candidates_g:
                        parts = candidates_g[0].get("content", {}).get("parts", [])
                        reply_text = "".join(p.get("text", "") for p in parts if "text" in p).strip()
                        if reply_text:
                            return {"reply": reply_text, "intent": resolved_intent, "handoffTriggered": False}
                    _LLM_FAILURE.set("error")
                else:
                    _LLM_FAILURE.set("quota" if _is_quota_error(resp.status_code, resp.text) else "error")
        except (httpx.TimeoutException, asyncio.TimeoutError) as err:
            print(f"[Gemini Timeout] {err}")
            _LLM_FAILURE.set("timeout")
        except Exception as err:
            print(f"[Gemini Fallback Exception] {type(err).__name__}")
            _LLM_FAILURE.set("error")

    return None


async def process_customer_query(session_id: str, message: str, channel: str = "WEBCHAT") -> Dict[str, Any]:
    """Wrapper sinkronisasi format akhir respons berdasarkan channel (WEBCHAT vs WHATSAPP)."""
    result = await _run_customer_query_core(session_id=session_id, message=message, channel=channel)
    if result and isinstance(result.get("reply"), str):
        result["reply"] = format_reply_for_channel(result["reply"], channel)
    return result


_EXACT_HANDOFF_TOKENS = {
    "0",
    "admin",
    "cs",
    "operator",
    "customer service",
    "staf admin",
    "hubungkan admin",
    "bicara admin",
    "agent",
}

_EXPLICIT_HANDOFF_PATTERN = re.compile(
    r"\b(?:bicara|ngobrol|chat|sambung(?:kan)?|hubung(?:kan|i)?|alih(?:kan)?|oper|minta|cari|panggil)\b"
    r"(?:\s+\w+){0,2}\s+\b(?:admin|cs|customer service|operator|staf|staff|manusia|orang)\b"
    r"|\b(?:ngobrol langsung|operator manusia|staf admin|minta bantuan admin|bicara dengan orang)\b"
)

_GREETING_TOKENS = {
    "halo",
    "hai",
    "hi",
    "hello",
    "helo",
    "hey",
    "p",
    "ping",
    "tes",
    "test",
    "permisi",
    "assalamualaikum",
    "assalamu'alaikum",
    "pagi",
    "siang",
    "sore",
    "malam",
    "selamat pagi",
    "selamat siang",
    "selamat sore",
    "selamat malam",
    "halo min",
    "halo kak",
    "halo bot",
    "halo codeva",
    "hai bot",
    "hai codeva",
    "halo admin",
}

_ACK_THANKS_TOKENS = {
    "makasih",
    "terima kasih",
    "terimakasih",
    "thanks",
    "thank you",
    "tq",
    "thx",
    "ok",
    "oke",
    "okay",
    "sip",
    "siap",
    "baik",
    "noted",
}


def _normalize_short_phrase(text: str) -> str:
    cleaned = re.sub(r"[!?.,~]+$", "", text.strip().lower()).strip()
    return re.sub(r"\s+", " ", cleaned)


def is_explicit_handoff_request(lower_msg: str) -> bool:
    """Hanya memicu eskalasi manusia dari niat eksplisit, bukan tebakan ML mentah pada sapaan."""
    normalized = _normalize_short_phrase(lower_msg)
    if normalized in _EXACT_HANDOFF_TOKENS:
        return True
    return bool(_EXPLICIT_HANDOFF_PATTERN.search(normalized))


# Kata-kata yang boleh muncul di pesan "basa-basi" (sapaan / terima kasih tanpa pertanyaan),
# mis. "halo min mau tanya", "selamat malam kak", "oke makasih ya". Kalau ada kata lain, pesan diteruskan ke model.
_GREETING_WORDS = {
    "halo", "hallo", "helo", "hai", "hi", "hello", "hey", "p", "ping", "tes", "test", "permisi", "assalamualaikum",
    "assalamu'alaikum", "selamat", "pagi", "siang", "sore", "malam", "lagi", "bot", "codeva",
}
_THANKS_WORDS = {"makasih", "terima", "kasih", "terimakasih", "thanks", "thank", "you", "tq", "thx", "ok", "oke",
                 "okay", "okee", "sip", "siap", "baik", "noted", "mantap", "mantab"}
_FILLER_WORDS = {"min", "kak", "ka", "kk", "bang", "mas", "mbak", "gan", "admin", "ya", "yaa", "yah", "dong", "nih",
                 "deh", "sih", "aja", "banyak", "bgt", "banget", "mau", "mo", "pengen", "ingin", "tanya", "nanya",
                 "bertanya", "nanya2", "tanya2", "boleh", "bisa", "saya", "aku", "gue", "gw", "dulu", "sebentar",
                 "bentar", "sedikit", "dikit", "info", "infonya", "ada", "yang", "mau", "kok", "ah", "eh", "hehe",
                 "wkwk", "udah", "sudah", "itu", "aja", "kalo", "kalau"}


def _small_talk_kind(normalized: str) -> Optional[str]:
    words = re.findall(r"[a-z0-9']+", normalized)
    if not words or len(words) > 8:
        return None
    if any(w not in _GREETING_WORDS | _THANKS_WORDS | _FILLER_WORDS for w in words):
        return None
    if any(w in _THANKS_WORDS for w in words):
        return "thanks"
    if any(w in _GREETING_WORDS for w in words):
        return "greeting"
    return None


def match_greeting_or_thanks(lower_msg: str, channel: str = "WEBCHAT") -> Optional[Dict[str, Any]]:
    """Menangani sapaan singkat dan ucapan terima kasih secara ramah tanpa nyasar ke handover/komplain."""
    normalized = _normalize_short_phrase(lower_msg)
    is_wa = str(channel or "WEBCHAT").upper() == "WHATSAPP"
    kind = _small_talk_kind(normalized)

    if normalized in _GREETING_TOKENS or kind == "greeting":
        if is_wa:
            reply = (
                "Halo! Selamat datang di *Codeva ServiceHub* 👋\n\n"
                "Saya asisten AI yang siap bantu kamu:\n"
                "1. *Cek jadwal & ketersediaan teknisi* (mis. _\"Apakah besok ada jadwal kosong?\"_)\n"
                "2. *Lacak status servis* (kirim nomor tiket `TKT-...`, `BKG-...`, atau `SRV-...`)\n"
                "3. *Tanya biaya, garansi, & estimasi servis*\n\n"
                "Ketik *0* kapan saja untuk bicara dengan admin, atau */help* untuk daftar perintah cepat."
            )
        else:
            reply = (
                "Halo! Selamat datang di **Codeva ServiceHub** 👋\n\n"
                "Ada yang bisa saya bantu hari ini?\n"
                "1. Cek jadwal teknisi & reservasi di [Kalender Ketersediaan](/calendar)\n"
                "2. Lacak status servis (kirim kode `TKT-...`, `BKG-...`, atau `SRV-...`)\n"
                "3. Informasi tarif, garansi, dan SOP di [Halaman FAQ](/faq)\n\n"
                "Atau ketik **'0'** jika ingin terhubung langsung dengan staf admin kami."
            )
        return {
            "reply": reply,
            "intent": "GREETING",
            "handoffTriggered": False,
        }

    if normalized in _ACK_THANKS_TOKENS or kind == "thanks":
        return {
            "reply": (
                "Sama-sama! Jika masih ada pertanyaan seputar servis laptop, cek jadwal teknisi, "
                "atau status tiket, langsung tulis di sini ya."
            ),
            "intent": "ACKNOWLEDGMENT",
            "handoffTriggered": False,
        }

    return None


def _maybe_forecast_reply(lower_msg: str) -> Optional[Dict[str, Any]]:
    """Balasan untuk pertanyaan jam ramai/durasi (aturan kata kunci FS, isi statis dari SOP)."""
    forecasting_triggers = [
        "forecast", "prediksi", "ramalan", "waktu terbaik", "paling sepi", "kapan sepi",
        "kapan harus ganti thermal paste", "kapan harus repasta", "siklus perawatan",
        "rekomendasi perawatan", "beban antrean", "estimasi pengerjaan", "durasi servis",
        "ramai jam berapa", "kapan toko sepi", "kapan waktu yang tepat"
    ]
    if any(k in lower_msg for k in forecasting_triggers):
        # Hanya fakta dari knowledge/sop_codeva.md. Belum ada data kepadatan antrean, jadi tidak ada angka ramai/sepi.
        forecast_reply = (
            "Aku belum punya data jam ramai atau sepi, jadi belum bisa memprediksi antrean.\n\n"
            "Info dari panduan Codeva:\n"
            "• Buka **Senin–Sabtu 10.00–22.00 WIB**, Minggu tutup.\n"
            "• Deep Cleaning + ganti thermal paste: sekitar **45–60 menit**.\n"
            "• Instal ulang OS: sekitar **60–90 menit**.\n"
            "• Kalau perlu menunggu suku cadang: sekitar **1–3 hari kerja**.\n\n"
            "Supaya jam penanganan pasti, booking di [Kalender Ketersediaan](/calendar), "
            "atau ketik '0' untuk konsultasi dengan admin."
        )
        return {
            "reply": forecast_reply,
            "intent": "CONSUMER_FORECAST",
            "handoffTriggered": False,
        }
    return None


AVAILABILITY_TRIGGERS = [
    "jadwal", "booking", "reservasi", "kosong", "tersedia", "ketersediaan",
    "teknisi", "kapan bisa datang", "bisa servis", "bisa datang", "jam buka",
    "hari ini bisa", "besok bisa", "lusa", "antre", "antrian"
]


async def _availability_reply(lower_msg: str) -> Dict[str, Any]:
    """Cek ketersediaan teknisi dari database (logika FS, dipanggil saat intent = technician_availability)."""
    # Tentukan target tanggal
    target_date = get_jakarta_date_offset(1) # Default besok
    date_label = "besok"

    day_map = {
        "senin": 1,
        "selasa": 2,
        "rabu": 3,
        "kamis": 4,
        "jumat": 5,
        "sabtu": 6,
        "minggu": 0,
    }

    if "hari ini" in lower_msg:
        target_date = get_jakarta_date_offset(0)
        date_label = "hari ini"
    elif "lusa" in lower_msg:
        target_date = get_jakarta_date_offset(2)
        date_label = "lusa"
    elif "besok" in lower_msg:
        target_date = get_jakarta_date_offset(1)
        date_label = "besok"
    else:
        found_day = False
        now_wib = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
        current_dow = (now_wib.weekday() + 1) % 7  # 0=Minggu, 1=Senin, ..., 6=Sabtu
        for day_name, target_dow in day_map.items():
            if day_name in lower_msg:
                offset = (target_dow - current_dow) % 7
                if offset == 0:
                    offset = 7  # Hari yang sama di minggu depan jika tidak sebut hari ini
                target_date = get_jakarta_date_offset(offset)
                date_label = f"hari {day_name.capitalize()}"
                found_day = True
                break
        if not found_day:
            target_date = get_jakarta_date_offset(1)
            date_label = "besok"

    avail_data = await call_internal_availability(target_date)
    if avail_data:
        if avail_data.get("isClosed"):
            return {
                "reply": (
                    f"Untuk tanggal **{target_date}** ({date_label}), outlet servis kami sedang libur atau tidak ada jadwal teknisi bertugas.\n\n"
                    f"Silakan periksa tanggal aktif lainnya langsung di [Kalender Ketersediaan](/calendar) untuk memilih jadwal yang cocok ya!"
                ),
                "intent": "AVAILABILITY",
                "handoffTriggered": False,
            }

        slots = avail_data.get("slots", [])
        active_techs = avail_data.get("totalActiveTechnicians", 0)
        scheduled_blocks = avail_data.get("scheduledBlocks", [])
        op_hours = avail_data.get("operatingHours") or {}
        open_time = op_hours.get("openTime") or "10:00"
        close_time = op_hours.get("closeTime") or "22:00"

        if scheduled_blocks:
            busy_lines = "\n".join(
                f"• **{b.get('startTime')} – {b.get('endTime')} WIB** ({b.get('technicianName', 'Teknisi')})"
                for b in scheduled_blocks[:8]
            )
            return {
                "reply": (
                    f"Untuk {date_label} (**{target_date}**), outlet buka **{open_time} – {close_time} WIB** dengan **{active_techs} teknisi bertugas**.\n\n"
                    f"Jadwal yang sudah terisi:\n{busy_lines}\n\n"
                    f"Di luar jam tersebut (atau teknisi lain yang masih kosong), kamu bebas datang atau langsung booking di [Jadwal & Booking Servis](/calendar)."
                ),
                "intent": "AVAILABILITY",
                "handoffTriggered": False,
            }
        elif len(slots) > 0:
            return {
                "reply": (
                    f"Kabar baik! Untuk {date_label} (**{target_date}**), **belum ada jadwal terisi** (jam **{open_time} – {close_time} WIB** masih kosong semua dengan **{active_techs} teknisi bertugas**).\n\n"
                    f"Kamu bisa bebas memilih jam kedatangan dan booking langsung di [Jadwal & Booking Servis](/calendar)."
                ),
                "intent": "AVAILABILITY",
                "handoffTriggered": False,
            }
        else:
            return {
                "reply": (
                    f"Untuk tanggal {target_date} ({date_label}), seluruh slot teknisi kami sudah terisi penuh.\n\n"
                    f"Kamu tetap bisa memilih hari lain atau mencari jadwal alternatif di [Kalender Ketersediaan](/calendar)."
                ),
                "intent": "AVAILABILITY",
                "handoffTriggered": False,
            }
    else:
        return {
            "reply": (
                "Kamu bisa mengecek jadwal teknisi yang masih tersedia dan langsung melakukan reservasi melalui "
                "halaman resmi [Kalender Ketersediaan](/calendar). Di sana kamu dapat melihat kapasitas jam kerja dan memilih slot yang kamu inginkan."
            ),
            "intent": "AVAILABILITY",
            "handoffTriggered": False,
        }


# Pemetaan label model AE -> nama intent lama yang dikembalikan ke backend (kompatibel dengan FS).
ML_TO_LEGACY_INTENT = {
    "service_status": "TRACKING",
    "technician_availability": "AVAILABILITY",
    "service_information": "FAQ_ANSWER",
    "complaint": "COMPLAINT",
    "other": "OUT_OF_SCOPE",
}

OUT_OF_SCOPE_REPLY_WEB = (
    "Maaf ya, untuk hal di luar urusan servis laptop aku belum bisa bantu 🙏\n\n"
    "Yang bisa aku bantu di Codeva ServiceHub:\n"
    "1. Cek jadwal & ketersediaan teknisi di [Kalender Ketersediaan](/calendar)\n"
    "2. Lacak status servis (kirim nomor `TKT-...`, `BKG-...`, atau `SRV-...`)\n"
    "3. Info tarif, garansi, dan SOP di [Halaman FAQ](/faq)\n\n"
    "Atau ketik **'0'** untuk bicara langsung dengan admin."
)
OUT_OF_SCOPE_REPLY_WA = (
    "Maaf ya, untuk hal di luar urusan servis laptop aku belum bisa bantu 🙏\n\n"
    "Yang bisa aku bantu:\n"
    "1. Cek jadwal & ketersediaan teknisi\n"
    "2. Lacak status servis (kirim nomor `TKT-...`, `BKG-...`, atau `SRV-...`)\n"
    "3. Info tarif, garansi, dan SOP\n\n"
    "Ketik *0* untuk bicara langsung dengan admin."
)


def _invalid_input_reply(message: str) -> Optional[Dict[str, Any]]:
    """Validasi input: pesan kosong atau terlalu panjang ditolak dengan pesan yang jelas (tanpa error)."""
    if not message or not message.strip():
        return {
            "reply": "Pesanmu kosong nih. Tulis dulu pertanyaanmu ya, misalnya soal tarif, garansi, jadwal teknisi, atau status servis.",
            "intent": "INVALID_INPUT",
            "handoffTriggered": False,
        }
    if len(message) > settings.MAX_MESSAGE_CHARS:
        return {
            "reply": (
                f"Pesanmu terlalu panjang (maksimal {settings.MAX_MESSAGE_CHARS} karakter). "
                "Boleh diringkas atau dipecah jadi beberapa pesan ya."
            ),
            "intent": "INVALID_INPUT",
            "handoffTriggered": False,
        }
    return None


def _decide_route(ml: Dict[str, Any]) -> str:
    """Tentukan alur dari hasil model intent. Label asing atau confidence di bawah ambang = low_confidence."""
    if not ml.get("success"):
        return "model_unavailable"
    label = ml.get("intent")
    if label not in ML_TO_LEGACY_INTENT:
        return "low_confidence"
    if float(ml.get("confidence", 0.0)) < settings.INTENT_CONFIDENCE_THRESHOLD:
        return "low_confidence"
    return str(label)


def _with_meta(result: Dict[str, Any], ml: Dict[str, Any], route: str, **extra: Any) -> Dict[str, Any]:
    """Tambahkan metadata inferensi (dipakai untuk transparansi/riwayat; backend lama mengabaikannya)."""
    result["mlIntent"] = ml.get("intent") if ml.get("success") else None
    result["confidence"] = ml.get("confidence") if ml.get("success") else None
    result["route"] = route
    result.update(extra)
    return result


def _rag_extractive_reply(chunks: List[Dict[str, Any]], channel: str) -> str:
    """Jawaban tanpa LLM: kutip potongan SOP paling relevan (maks ~700 karakter, dipotong di batas baris)."""
    best = chunks[0]
    body = best["content"].split("\n", 1)[1] if "\n" in best["content"] else best["content"]
    body = body.strip()
    if len(body) > 700:
        cut = body[:700].rsplit("\n", 1)[0]
        body = (cut or body[:700]).rstrip() + " …"
    title = f"*{best['section']}*" if str(channel).upper() == "WHATSAPP" else f"**{best['section']}**"
    tail = "" if str(channel).upper() == "WHATSAPP" else "\n\nDetail lengkap ada di [Halaman FAQ](/faq)."
    return f"Berikut info dari panduan resmi Codeva — {title}:\n\n{body}{tail}"


async def _answer_from_knowledge(
    session_id: str, message: str, ml: Dict[str, Any], route: str, channel: str, allow_clarify: bool
) -> Dict[str, Any]:
    """Alur pertanyaan informasi: RAG + LLM -> FAQ database -> kutipan SOP (RAG) -> kata kunci -> klarifikasi."""
    ml_label = ml.get("intent") if ml.get("success") else None
    llm_result = await try_llm_call(session_id, message, classified_intent=ml_label, channel=channel)
    if llm_result:
        return _with_meta(llm_result, ml, route, llmUsed=True, degraded=False)

    note = llm_failure_note(channel)
    degraded = bool(note)

    faq_matches = await call_internal_faq(message)
    if faq_matches:
        return _with_meta(
            {
                "reply": (
                    f"{faq_matches[0].get('answer')}\n\n"
                    "Ingin tahu lebih banyak? Silakan kunjungi [Halaman FAQ Lengkap](/faq) atau ketik '0' jika butuh bantuan admin."
                    f"{note}"
                ),
                "intent": "FAQ_ANSWER",
                "handoffTriggered": False,
            },
            ml, route, llmUsed=False, degraded=degraded, source="faq_db",
        )

    chunks = rag_engine.retrieve(message, top_k=settings.RAG_TOP_K, min_similarity=settings.RAG_MIN_SIMILARITY)
    if chunks:
        return _with_meta(
            {
                "reply": _rag_extractive_reply(chunks, channel) + note,
                "intent": "FAQ_ANSWER",
                "handoffTriggered": False,
            },
            ml, route, llmUsed=False, degraded=degraded, source="rag_sop",
            retrieval={"mode": rag_engine.retrieval_mode,
                       "chunks": [{"section": c["section"], "score": c["similarity_score"]} for c in chunks]},
        )

    conf = float(ml.get("confidence") or 0.0) if ml.get("success") else 0.0
    min_matches = 1 if (route == "model_unavailable" or conf >= 0.80) else 2
    kb_answer = find_knowledge_answer(message, min_matches=min_matches)
    if kb_answer:
        return _with_meta(
            {
                "reply": f"{kb_answer}\n\nInformasi panduan lengkap dapat dilihat di [Halaman FAQ](/faq).{note}",
                "intent": "GENERAL_FAQ",
                "handoffTriggered": False,
            },
            ml, route, llmUsed=False, degraded=degraded, source="keyword_kb",
        )

    return _with_meta(
        {
            "reply": (
                "Hmm, aku belum yakin maksud pertanyaanmu. Aku bisa bantu:\n"
                "1. Mengecek ketersediaan & jadwal teknisi di [Kalender Ketersediaan](/calendar)\n"
                "2. Melacak status servis (sebutkan nomor tiket/nota seperti `TKT-7B29E1`, `BKG-...`, atau `SRV-2026-0042`)\n"
                "3. Menjawab pertanyaan seputar tarif, garansi, dan SOP di [Halaman FAQ](/faq)\n\n"
                "Boleh diulang dengan kalimat lain, atau ketik **'0'** untuk terhubung dengan staf kami."
                f"{note}"
            ),
            "intent": "LOW_CONFIDENCE" if allow_clarify else "OUT_OF_SCOPE",
            "handoffTriggered": False,
        },
        ml, route, llmUsed=False, degraded=degraded, source="clarification",
    )


def _complaint_reply(channel: str, sentiment: Dict[str, Any]) -> Dict[str, Any]:
    # handoffTriggered menyambungkan obrolan ke admin, tetapi TIDAK membuat tiket komplain di backend.
    head = (
        "Mohon maaf banget atas ketidaknyamanan yang kamu alami 🙏 Obrolan ini kami sambungkan ke staf admin "
        "Codeva. Mohon tunggu balasan admin di sini ya.\n\n"
    )
    if str(channel or "WEBCHAT").upper() == "WHATSAPP":
        form = "Supaya tercatat sebagai tiket, isi juga menu *Klaim Garansi & Keluhan* di portal Codeva ServiceHub. "
    else:
        form = "Supaya tercatat sebagai tiket, isi juga [Formulir Keluhan](/complaints). "
    reply = head + form + "Tiket komplain ditindaklanjuti maksimal 1x24 jam kerja."
    return {"reply": reply, "intent": "COMPLAINT", "handoffTriggered": True}


# 15. Keluhan soal GEJALA perangkat ("laptop saya lemot") berbeda dengan komplain soal LAYANAN.
_SYMPTOM_PATTERN = re.compile(
    r"\b(?:lemot|lambat|nge-?lag|lag|nge-?hang|hang|panas|overheat|bising|berisik|mati|restart|"
    r"blue ?screen|blank|bergaris|kedip|boros|drop|error|rusak|retak|pecah)\b"
)
# Bila salah satu muncul, tetap dianggap komplain (sengaja longgar: lebih baik salah ke admin).
_SERVICE_COMPLAINT_PATTERN = re.compile(
    r"\b(?:servis|service|diservis|di servis|servisan|nya servis|kemarin|kemaren|kmrn|abis|habis|setelah|sesudah|"
    r"sejak|masih|lagi|lg|balik|kok|malah|jadi|jd|tambah|makin|belum|blm|tidak|nggak|gak|ga|"
    r"kecewa|komplain|keluhan|parah|jelek|buruk|kesal|kesel|marah|rugi|refund|tanggung jawab|"
    r"garansi|klaim|teknisi|admin|pelayanan|bayar|diganti|dibenerin|diperbaiki)\b"
)


def is_symptom_only(lower_msg: str) -> bool:
    return bool(_SYMPTOM_PATTERN.search(lower_msg)) and not _SERVICE_COMPLAINT_PATTERN.search(lower_msg)


def _symptom_reply() -> Dict[str, Any]:
    return {
        "reply": (
            "Kendala seperti itu bisa kami periksa. Pengecekan di meja servis **gratis** jika perbaikan dilanjutkan "
            "(kalau dibatalkan setelah unit dibongkar, biaya diagnosa Rp35.000).\n\n"
            "Kamu bisa booking di [Kalender Ketersediaan](/calendar). Kalau kendalanya muncul setelah servis di "
            "Codeva, ketik '0' supaya disambungkan ke admin."
        ),
        "intent": "FAQ_ANSWER",
        "handoffTriggered": False,
    }


async def _run_customer_query_core(session_id: str, message: str, channel: str = "WEBCHAT") -> Dict[str, Any]:
    """Memproses pesan pelanggan. Model intent buatan AE MENGARAHKAN alur:

    0. Validasi input (kosong / terlalu panjang).
    1. Sapaan & ucapan terima kasih (aturan singkat, tanpa model).
    2. Permintaan eksplisit bicara dengan admin ('0', 'admin', ...) -> handoff. (Tidak ada kelas handoff
       di model, jadi ini aturan eksplisit.)
    3. Klasifikasi intent (model ML) -> route:
         service_status           -> lookup nomor tiket (TKT-/BKG-/SRV-) atau minta nomornya
         technician_availability  -> cek ketersediaan teknisi di database
         service_information      -> RAG (ChromaDB) + LLM, dengan fallback bertingkat
         complaint                -> empati + diteruskan ke admin (handoff) + sentimen
                                     (kecuali hanya menyebut gejala perangkat -> symptom_inquiry, tanpa handoff)
         other                    -> tolak sopan (di luar konteks usaha)
         confidence < ambang      -> RAG/LLM dengan prompt yang menolak di luar konteks, atau klarifikasi
         model tidak tersedia     -> mode degradasi: aturan kata kunci lama
    Nomor tiket yang tertulis jelas di pesan selalu didahulukan (deterministik).
    """
    invalid = _invalid_input_reply(message)
    if invalid:
        return invalid

    cleaned_msg = message.strip()
    lower_msg = cleaned_msg.lower()
    is_wa = str(channel or "WEBCHAT").upper() == "WHATSAPP"

    greeting_match = match_greeting_or_thanks(lower_msg, channel=channel)
    if greeting_match:
        return greeting_match

    if is_explicit_handoff_request(lower_msg):
        if is_wa:
            handoff_reply = (
                "Tentu, obrolan ini langsung kami sambungkan ke antrean staf admin Codeva ya. "
                "Mohon tunggu sebentar, rekan kami akan segera membalas di sini.\n\n"
                "_Jika ingin kembali tanya ke Asisten AI sebelum admin membalas, ketik */reset* atau *batal*._"
            )
        else:
            handoff_reply = (
                "Tentu, permintaan kamu sudah kami terima! Obrolan ini langsung kami sambungkan ke staf admin Codeva ya. "
                "Mohon tunggu sebentar, rekan kami akan segera membalas di sini."
            )
        return {"reply": handoff_reply, "intent": "HUMAN_HANDOFF", "handoffTriggered": True}

    # --- Klasifikasi intent (model ML)
    ml = model_manager.predict_intent(cleaned_msg)
    route = _decide_route(ml)

    # --- Nomor tiket eksplisit (SRV-..., TKT-..., BKG-...) -> lookup status
    match_srv = re.search(
        r"\b(?:SRV-\d{4}-[\dA-Z-]+|TKT-[A-Z0-9]{4,12}|BKG-\d{8}-\d{4})\b",
        cleaned_msg,
        re.IGNORECASE,
    )
    if match_srv:
        service_number = match_srv.group(0).upper()
        data = await call_internal_service_lookup(service_number)
        if data:
            status_desc = {
                "RECEIVED": "sudah kami terima di outlet dan sedang menunggu giliran pemeriksaan teknisi",
                "DIAGNOSING": "sedang dalam tahap pemeriksaan mendalam oleh tim teknisi",
                "WAITING_PARTS": "sedang menunggu kedatangan suku cadang pengganti",
                "IN_PROGRESS": "sedang dalam pengerjaan oleh teknisi kami",
                "TESTING": "tahap perbaikan selesai dan sedang melalui pengujian performa",
                "READY_FOR_PICKUP": "sudah selesai diperbaiki dan siap kamu ambil di outlet!",
                "COMPLETED": "sudah diserahkan kepada pelanggan dan servis selesai",
            }.get(data.get("status", ""), "dalam pengerjaan")

            reply_text = (
                f"Halo! Untuk perangkat {data.get('device', 'kamu')} dengan nomor nota **{data.get('serviceNumber', service_number)}**, "
                f"saat ini statusnya **{status_desc}**.\n\n"
                f"• Keluhan awal: {data.get('reportedIssue', '-')}\n"
                f"• Catatan teknisi: {data.get('technicianNotes', 'Belum ada catatan tambahan')}\n\n"
                f"Kamu juga bisa melihat linimasa pengerjaan lengkap di menu [Lacak Servis](/tracking)."
            )
            return _with_meta({"reply": reply_text, "intent": "TRACKING", "handoffTriggered": False}, ml, "ticket_code")
        return _with_meta(
            {
                "reply": f"Nomor nota **{service_number}** belum tercatat di sistem kami. Mohon pastikan kembali nomor tanda terima sesuai yang tertera pada lembar nota atau hubungi admin dengan ketik '0'.",
                "intent": "TRACKING",
                "handoffTriggered": False,
            },
            ml, "ticket_code",
        )

    # --- Routing berdasarkan intent
    if route == "technician_availability":
        return _with_meta(await _availability_reply(lower_msg), ml, route)

    if route == "service_status":
        return _with_meta(
            {
                "reply": (
                    "Untuk cek status servis, kirim nomor tiket/nota kamu ya (formatnya `TKT-...`, `BKG-...`, atau `SRV-...`). "
                    "Kamu juga bisa melacaknya langsung di menu [Lacak Servis](/tracking)."
                    if not is_wa else
                    "Untuk cek status servis, kirim nomor tiket/nota kamu ya (formatnya `TKT-...`, `BKG-...`, atau `SRV-...`)."
                ),
                "intent": "TRACKING",
                "handoffTriggered": False,
            },
            ml, route,
        )

    if route == "complaint" and is_symptom_only(lower_msg):
        return _with_meta(_symptom_reply(), ml, "symptom_inquiry", llmUsed=False)

    if route == "complaint":
        senti = model_manager.predict_sentiment(cleaned_msg)
        res = _complaint_reply(channel, senti)
        extra = {"sentiment": senti.get("sentiment"), "sentimentConfidence": senti.get("confidence")} \
            if senti.get("success") else {}
        return _with_meta(res, ml, route, **extra)

    if route == "other":
        return _with_meta(
            {"reply": OUT_OF_SCOPE_REPLY_WA if is_wa else OUT_OF_SCOPE_REPLY_WEB,
             "intent": "OUT_OF_SCOPE", "handoffTriggered": False},
            ml, route, llmUsed=False,
        )

    # --- Mode degradasi tanpa model: aturan kata kunci lama (forecast & ketersediaan)
    if route == "model_unavailable":
        forecast = _maybe_forecast_reply(lower_msg)
        if forecast:
            return _with_meta(forecast, ml, route, degraded=True)
        if any(k in lower_msg for k in AVAILABILITY_TRIGGERS):
            return _with_meta(await _availability_reply(lower_msg), ml, route, degraded=True)

    # --- Pertanyaan informasi / confidence rendah / model tidak tersedia
    if route == "service_information":
        forecast = _maybe_forecast_reply(lower_msg)
        if forecast:
            return _with_meta(forecast, ml, route)
    return await _answer_from_knowledge(
        session_id, cleaned_msg, ml, route, channel, allow_clarify=(route != "service_information")
    )


def _to_json_schema_type(schema: Any) -> Any:
    """Konversi deklarasi parameter UPPERCASE gaya Gemini menjadi JSON Schema standar OpenAI."""
    if isinstance(schema, dict):
        out = {}
        for k, v in schema.items():
            if k == "type" and isinstance(v, str):
                out[k] = v.lower()
            else:
                out[k] = _to_json_schema_type(v)
        return out
    if isinstance(schema, list):
        return [_to_json_schema_type(item) for item in schema]
    return schema


async def run_shop_assistant_chat(
    messages: List[Dict[str, Any]],
    tools: List[Dict[str, Any]],
    role: str = "admin",
) -> Dict[str, Any]:
    """Menjalankan percakapan tool-calling untuk AI Auto Input di Dashboard Toko secara aman di server."""
    now_wib = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
    current_date = now_wib.strftime("%Y-%m-%d %H:%M WIB")
    system_prompt = (
        "You are a professional AI Assistant for a POS, Service Scheduling, and Inventory system called CodevaTech. "
        "You communicate primarily in Indonesian. Be concise, polite, and accurate. "
        f"Current Date and Time: {current_date}. "
        "IMPORTANT: For 'add_schedule' and 'update_schedule_details', 'scheduled_at' MUST be a full ISO8601 string with local WIB offset '+07:00', e.g. '2026-11-12T14:00:00+07:00'. "
        f"Authenticated user role: {role}."
    )

    openai_messages: List[Dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for m in messages:
        msg_role = m.get("role")
        if msg_role == "user":
            openai_messages.append({"role": "user", "content": m.get("content") or ""})
        elif msg_role == "assistant":
            if m.get("tool_calls"):
                openai_messages.append({
                    "role": "assistant",
                    "content": m.get("content") or None,
                    "tool_calls": [
                        {
                            "id": tc.get("id") or "call_1",
                            "type": "function",
                            "function": tc.get("function", {}),
                        }
                        for tc in m["tool_calls"]
                    ],
                })
            else:
                openai_messages.append({"role": "assistant", "content": m.get("content") or ""})
        elif msg_role == "tool":
            openai_messages.append({
                "role": "tool",
                "tool_call_id": m.get("tool_call_id") or "call_1",
                "name": m.get("name") or "",
                "content": str(m.get("content") or ""),
            })

    openai_tools = [
        {
            "type": "function",
            "function": {
                "name": t.get("name"),
                "description": t.get("description", ""),
                "parameters": _to_json_schema_type(t.get("parameters", {"type": "object", "properties": {}})),
            },
        }
        for t in tools
        if t.get("name")
    ]

    api_key = settings.LLM_API_KEY or settings.OPENAI_API_KEY
    base_url = settings.LLM_BASE_URL

    if api_key and base_url:
        payload: Dict[str, Any] = {
            "model": settings.LLM_MODEL,
            "messages": openai_messages,
            "temperature": 0.2,
            "max_tokens": 1200,
            "stream": False,
        }
        # Field "reasoning" bukan bagian API OpenAI standar; Gemini menolaknya (400), jadi hanya dikirim ke provider lain.
        if "googleapis.com" not in str(base_url):
            payload["reasoning"] = {"effort": "none"}
        if openai_tools:
            payload["tools"] = openai_tools
            payload["tool_choice"] = "auto"

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://codeva.id",
            "X-Title": "CodevaTech Internal Assistant",
        }

        clean_base = base_url.rstrip("/")
        candidates = [clean_base]
        if "localhost" in clean_base or "127.0.0.1" in clean_base:
            candidates.append(
                clean_base.replace("localhost", "host.docker.internal").replace("127.0.0.1", "host.docker.internal")
            )
            candidates.append(
                clean_base.replace("localhost", "host.containers.internal").replace("127.0.0.1", "host.containers.internal")
            )

        for candidate_url in candidates:
            endpoint = f"{candidate_url}/chat/completions"
            try:
                async with httpx.AsyncClient(timeout=25.0) as client:
                    resp = await client.post(endpoint, json=payload, headers=headers)
                    if resp.status_code == 200:
                        data = resp.json()
                        choices = data.get("choices", [])
                        if choices:
                            msg_out = choices[0].get("message", {})
                            tcalls = msg_out.get("tool_calls") or []
                            if tcalls:
                                normalized_calls = []
                                for idx, tc in enumerate(tcalls):
                                    fn = tc.get("function") or {}
                                    args = fn.get("arguments", "{}")
                                    if isinstance(args, dict):
                                        args = json.dumps(args)
                                    normalized_calls.append({
                                        "id": tc.get("id") or f"call_{idx}",
                                        "function": {
                                            "name": fn.get("name"),
                                            "arguments": args,
                                        },
                                    })
                                return {"role": "assistant", "tool_calls": normalized_calls}
                            return {
                                "role": "assistant",
                                "content": (msg_out.get("content") or "").strip() or "Permintaan diproses.",
                            }
            except Exception as err:
                print(f"[Shop AI Proxy Error] {endpoint}: {err}")

    return {
        "role": "assistant",
        "content": "Layanan AI asisten toko sedang tidak terhubung ke provider LLM. Silakan periksa konfigurasi LLM_BASE_URL & LLM_API_KEY di server.",
    }
