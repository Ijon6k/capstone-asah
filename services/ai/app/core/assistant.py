import datetime
import json
import re
from typing import Any, Dict, List, Optional
import httpx

from ..config import settings
from ..retrieval.knowledge import find_knowledge_answer, load_sop_markdown
from ..retrieval.rag_engine import rag_engine
from .models_manager import model_manager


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


async def try_llm_call(
    session_id: str,
    message: str,
    classified_intent: Optional[str] = None,
    channel: str = "WEBCHAT",
) -> Optional[Dict[str, Any]]:
    """Mencoba memanggil OpenAI-compatible LLM API atau Google Gemini."""
    api_key = settings.LLM_API_KEY or settings.OPENAI_API_KEY
    base_url = settings.LLM_BASE_URL
    resolved_intent = classified_intent or "LLM_GENERATED"
    is_whatsapp = str(channel or "WEBCHAT").upper() == "WHATSAPP"

    if is_whatsapp:
        channel_rule = (
            "Kamu sedang membalas langsung di chat WhatsApp. Jawab murni berbasis percakapan teks, "
            "gunakan format tebal satu bintang (*teks*) bukan **teks**, dan JANGAN sertakan link relatif seperti [Kalender](/calendar) atau (/faq). "
            "Arahkan pelanggan cukup membalas chat WA ini (tanya jadwal hari apa, kirim nomor tiket TKT-.../BKG-.../SRV-..., atau ketik '0' untuk bicara dengan admin)."
        )
    else:
        channel_rule = "Sertakan tautan [Kalender Ketersediaan](/calendar) atau [Halaman FAQ](/faq) jika relevan."

    system_instruction = (
        "Kamu adalah asisten resmi Codeva ServiceHub, pusat servis laptop profesional. "
        "Jawab dengan sopan, ramah, berbasis fakta, ringkas, dan gunakan Bahasa Indonesia yang baik. "
        "Gunakan tool yang tersedia untuk mencari ketersediaan teknisi atau mengecek status servis. "
        "Jangan pernah mengarang ketersediaan atau nomor booking palsu. "
        f"{channel_rule}"
    )

    # RAG Vector Retrieval: Mengambil potongan SOP paling relevan dengan Cosine Similarity
    retrieved_chunks = rag_engine.retrieve(message, top_k=3, min_similarity=0.20)
    if retrieved_chunks:
        rag_context = "\n\n".join([
            f"--- [RAG Chunk {i+1}: {c['section']} (Relevansi: {c['similarity_score']})] ---\n{c['content']}"
            for i, c in enumerate(retrieved_chunks)
        ])
        system_instruction += (
            f"\n\nBerikut adalah potongan Dokumen SOP Resmi yang relevan dengan pertanyaan pelanggan (hasil RAG Dense Embedding Search):\n{rag_context}\n"
            "Utamakan data biaya, alur, dan kebijakan garansi di atas saat menyusun jawaban."
        )
    else:
        sop_doc = load_sop_markdown()
        if sop_doc:
            system_instruction += f"\n\nRingkasan SOP Toko:\n{sop_doc[:1200]}"

    if api_key and base_url:
        payload = {
            "model": settings.LLM_MODEL,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": message},
            ],
            "temperature": 0.2,
            "max_tokens": 1200,
            "reasoning": {"effort": "none"},
            "stream": False,
        }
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
            endpoint = f"{candidate_url}/chat/completions"
            try:
                async with httpx.AsyncClient(timeout=25.0) as client:
                    resp = await client.post(endpoint, json=payload, headers=headers)
                    if resp.status_code == 200:
                        data = resp.json()
                        choices = data.get("choices", [])
                        if choices:
                            message_data = choices[0].get("message", {})
                            reply_text = (message_data.get("content") or "").strip()
                            if reply_text:
                                return {
                                    "reply": reply_text,
                                    "intent": resolved_intent,
                                    "handoffTriggered": False,
                                }
                    else:
                        print(f"[LLM API Error] {endpoint} Status {resp.status_code}: {resp.text}")
            except Exception as err:
                print(f"[LLM Call Attempt Failed] {endpoint}: {err}")

    # Fallback jika GEMINI_API_KEY Google langsung tersedia
    if settings.GEMINI_API_KEY:
        gemini_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
        gemini_payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": f"Konteks sistem: {system_instruction}\n\nPesan pelanggan: {message}"}],
                }
            ],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 400,
            },
        }
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.post(gemini_url, json=gemini_payload)
                if resp.status_code == 200:
                    data = resp.json()
                    candidates = data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        reply_text = "".join(p.get("text", "") for p in parts if "text" in p).strip()
                        if reply_text:
                            return {
                                "reply": reply_text,
                                "intent": resolved_intent,
                                "handoffTriggered": False,
                            }
        except Exception as err:
            print(f"[Gemini Fallback Exception] {err}")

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


def match_greeting_or_thanks(lower_msg: str, channel: str = "WEBCHAT") -> Optional[Dict[str, Any]]:
    """Menangani sapaan singkat dan ucapan terima kasih secara ramah tanpa nyasar ke handover/komplain."""
    normalized = _normalize_short_phrase(lower_msg)
    is_wa = str(channel or "WEBCHAT").upper() == "WHATSAPP"

    if normalized in _GREETING_TOKENS:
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

    if normalized in _ACK_THANKS_TOKENS:
        return {
            "reply": (
                "Sama-sama! Jika masih ada pertanyaan seputar servis laptop, cek jadwal teknisi, "
                "atau status tiket, langsung tulis di sini ya."
            ),
            "intent": "ACKNOWLEDGMENT",
            "handoffTriggered": False,
        }

    return None


async def _run_customer_query_core(session_id: str, message: str, channel: str = "WEBCHAT") -> Dict[str, Any]:
    """Memproses pesan pelanggan:
    1. Tangani sapaan singkat & ucapan terima kasih dengan ramah.
    2. Cek pemicu eksplisit eskalasi staf admin manusia ('0', 'admin', dll).
    3. Cek apakah ada nomor tanda terima servis (format: SRV-YYYY-XXXX).
    4. Coba panggil LLM jika API key terkonfigurasi.
    5. Jika LLM tidak ada / gagal / dinonaktifkan: jalankan engine berbasis fakta & tool internal database.
    """
    cleaned_msg = message.strip()
    lower_msg = cleaned_msg.lower()

    # 0. Tangani sapaan singkat / ping / terima kasih sebelum klasifikasi ML
    greeting_match = match_greeting_or_thanks(lower_msg, channel=channel)
    if greeting_match:
        return greeting_match

    # 1. Pemicu Handoff Admin Manusia (harus eksplisit agar chat biasa tidak mengunci AI)
    if is_explicit_handoff_request(lower_msg):
        if str(channel or "WEBCHAT").upper() == "WHATSAPP":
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
        return {
            "reply": handoff_reply,
            "intent": "HUMAN_HANDOFF",
            "handoffTriggered": True,
        }

    # 2. Evaluasi Model Machine Learning Klasifikasi Intent (untuk konteks LLM/analitik, bukan kunci handover)
    ml_intent = "GENERAL_FAQ"
    intent_eval = model_manager.predict_intent(cleaned_msg)
    if intent_eval.get("success"):
        ml_intent = intent_eval.get("intent", "GENERAL_FAQ")

    # 2. Cek nomor tanda terima servis (SRV-..., TKT-..., atau BKG-...)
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
            return {
                "reply": reply_text,
                "intent": "TRACKING",
                "handoffTriggered": False,
            }
        else:
            return {
                "reply": f"Nomor nota **{service_number}** belum tercatat di sistem kami. Mohon pastikan kembali nomor tanda terima sesuai yang tertera pada lembar nota atau hubungi admin dengan ketik '0'.",
                "intent": "TRACKING",
                "handoffTriggered": False,
            }

    # 2.5. AI Forecasting Konsumen & Rekomendasi Siklus Perawatan Laptop
    forecasting_triggers = [
        "forecast", "prediksi", "ramalan", "waktu terbaik", "paling sepi", "kapan sepi",
        "kapan harus ganti thermal paste", "kapan harus repasta", "siklus perawatan",
        "rekomendasi perawatan", "beban antrean", "estimasi pengerjaan", "durasi servis",
        "ramai jam berapa", "kapan toko sepi", "kapan waktu yang tepat"
    ]
    if any(k in lower_msg for k in forecasting_triggers):
        forecast_reply = (
            "✨ **AI Consumer Forecast & Rekomendasi Perawatan Codeva** ✨\n\n"
            "📊 **Prediksi Kepadatan & Waktu Kunjungan Terbaik:**\n"
            "• **Waktu Paling Fleksibel (Low Traffic):** Hari **Selasa s/d Kamis** pukul **10:00 - 14:00 WIB** (rata-rata antrean sangat cepat, ~15 menit).\n"
            "• **Waktu Padat (Peak Hours):** Hari **Jumat sore & Sabtu** terjadi lonjakan reservasi ~35-40% (outlet buka Senin–Sabtu 10:00–22:00 WIB, Minggu tutup).\n\n"
            "🛠️ **Rekomendasi Siklus Perawatan Optimal:**\n"
            "• **Laptop Office / Harian:** Pembersihan debu & repasta tiap **6 - 9 bulan** sekali.\n"
            "• **Laptop Gaming / Render / Coding:** Pembersihan & repasta tiap **4 - 6 bulan** sekali atau jika suhu idle sudah tembus >55°C.\n\n"
            "⏱️ **Estimasi Durasi Pengerjaan:**\n"
            "• *Deep Clean + Repasta Standar/Premium:* 45 - 90 menit (bisa ditunggu di workshop).\n"
            "• *Diagnostik Motherboard/Pergantian Komponen:* 1 - 3 hari kerja dengan update live di tracking.\n\n"
            "Kamu bisa langsung mengamankan slot kunjungan bebas antre di [Kalender Ketersediaan](/calendar) atau ketik '0' untuk berkonsultasi langsung dengan admin."
        )
        return {
            "reply": forecast_reply,
            "intent": "CONSUMER_FORECAST",
            "handoffTriggered": False,
        }

    # 3. Cek pertanyaan ketersediaan / jadwal teknisi / booking
    availability_triggers = [
        "jadwal", "booking", "reservasi", "kosong", "tersedia", "ketersediaan",
        "teknisi", "kapan bisa datang", "bisa servis", "bisa datang", "jam buka",
        "hari ini bisa", "besok bisa", "lusa", "antre", "antrian"
    ]
    if any(k in lower_msg for k in availability_triggers):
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

    # 4. Coba panggil LLM jika API key tersedia
    llm_result = await try_llm_call(session_id, cleaned_msg, classified_intent=ml_intent, channel=channel)
    if llm_result:
        return llm_result

    # 5. Cari jawaban di Basis Pengetahuan FAQ Database
    faq_matches = await call_internal_faq(cleaned_msg)
    if faq_matches and len(faq_matches) > 0:
        best_faq = faq_matches[0]
        return {
            "reply": (
                f"{best_faq.get('answer')}\n\n"
                f"Ingin tahu lebih banyak? Silakan kunjungi [Halaman FAQ Lengkap](/faq) atau ketik '0' jika butuh bantuan admin."
            ),
            "intent": "FAQ_ANSWER",
            "handoffTriggered": False,
        }

    # 6. Fallback ke SOP statis lokal (knowledge.py)
    kb_answer = find_knowledge_answer(cleaned_msg)
    if kb_answer:
        return {
            "reply": f"{kb_answer}\n\nInformasi panduan lengkap dapat dilihat di [Halaman FAQ](/faq).",
            "intent": "GENERAL_FAQ",
            "handoffTriggered": False,
        }

    # 7. Fallback Ramah Santun Terstruktur jika di luar pemahaman
    return {
        "reply": (
            "Halo! Saya asisten virtual Codeva ServiceHub. Saya dapat membantu kamu:\n"
            "1. Mengecek ketersediaan & jadwal teknisi di [Kalender Ketersediaan](/calendar)\n"
            "2. Melacak status pengerjaan servis (sebutkan nomor tiket/nota seperti `TKT-7B29E1`, `BKG-...`, atau `SRV-2026-0042`)\n"
            "3. Menjawab pertanyaan seputar tarif, garansi, dan SOP di [Halaman FAQ](/faq)\n\n"
            "Jika kamu ingin terhubung langsung dengan tim staf kami, silakan ketik **'0'** ya!"
        ),
        "intent": "OUT_OF_SCOPE",
        "handoffTriggered": False,
    }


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
            "reasoning": {"effort": "none"},
            "stream": False,
        }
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
