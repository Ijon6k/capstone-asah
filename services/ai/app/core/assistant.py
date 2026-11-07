import datetime
import re
from typing import Any, Dict, List, Optional
import httpx

from ..config import settings
from ..retrieval.knowledge import find_knowledge_answer, load_sop_markdown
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


async def try_llm_call(session_id: str, message: str, classified_intent: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Mencoba memanggil OpenAI-compatible LLM API atau Google Gemini."""
    api_key = settings.LLM_API_KEY or settings.OPENAI_API_KEY
    base_url = settings.LLM_BASE_URL
    resolved_intent = classified_intent or "LLM_GENERATED"

    system_instruction = (
        "Kamu adalah asisten resmi Codeva ServiceHub, pusat servis laptop profesional. "
        "Jawab dengan sopan, ramah, berbasis fakta, ringkas, dan gunakan Bahasa Indonesia yang baik. "
        "Gunakan tool yang tersedia untuk mencari ketersediaan teknisi atau mengecek status servis. "
        "Jangan pernah mengarang ketersediaan atau nomor booking palsu. "
        "Sertakan tautan [Kalender Ketersediaan](/calendar) atau [Halaman FAQ](/faq) jika relevan."
    )

    sop_doc = load_sop_markdown()
    if sop_doc:
        system_instruction += f"\n\nBerikut ringkasan Dokumen Standar Operasional Prosedur (SOP) Resmi Codeva ServiceHub:\n{sop_doc}"

    if api_key and base_url:
        payload = {
            "model": settings.LLM_MODEL,
            "messages": [
                {"role": "system", "content": system_instruction},
                {"role": "user", "content": message},
            ],
            "temperature": 0.2,
            "max_tokens": 400,
            "stream": False,
        }
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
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
                            reply_text = choices[0].get("message", {}).get("content", "").strip()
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


async def process_customer_query(session_id: str, message: str) -> Dict[str, Any]:
    """Memproses pesan pelanggan:
    1. Cek pemicu eskalasi staf admin manusia ('0', 'admin', dll).
    2. Cek apakah ada nomor tanda terima servis (format: SRV-YYYY-XXXX).
    3. Coba panggil LLM jika API key terkonfigurasi.
    4. Jika LLM tidak ada / gagal / dinonaktifkan: jalankan engine berbasis fakta & tool internal database.
    """
    cleaned_msg = message.strip()
    lower_msg = cleaned_msg.lower()

    # 0. Evaluasi Model Machine Learning Klasifikasi Intent (intent_classifier.joblib)
    ml_intent = "GENERAL_FAQ"
    intent_eval = model_manager.predict_intent(cleaned_msg)
    if intent_eval.get("success"):
        ml_intent = intent_eval.get("intent", "GENERAL_FAQ")

    # 1. Pemicu Handoff Admin Manusia
    if lower_msg in ["0", "admin", "bantuan", "cs"] or ml_intent == "HUMAN_HANDOFF" or any(
        k in lower_msg for k in ["bicara admin", "operator", "orang", "staf", "ngobrol langsung", "hubungkan"]
    ):
        return {
            "reply": "Tentu, permintaan kamu sudah kami terima! Obrolan ini langsung kami sambungkan ke staf admin Codeva ya. Mohon tunggu sebentar, rekan kami akan segera membalas di sini.",
            "intent": "HUMAN_HANDOFF",
            "handoffTriggered": True,
        }

    # 2. Cek nomor tanda terima servis (SRV-YYYY-XXXX)
    match_srv = re.search(r"SRV-\d{4}-\d{4}", cleaned_msg, re.IGNORECASE)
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
                f"Halo! Untuk perangkat {data.get('device', 'kamu')} dengan nomor nota **{service_number}**, "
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

            if len(slots) > 0:
                sample_times = [s["time"] for s in slots[:4]]
                sample_str = ", ".join(sample_times)
                return {
                    "reply": (
                        f"Kabar baik! Untuk {date_label} (**{target_date}**), ada **{len(slots)} slot waktu tersedia** "
                        f"dengan **{active_techs} teknisi aktif** bertugas.\n\n"
                        f"Beberapa slot yang masih terbuka: **{sample_str}** WIB.\n\n"
                        f"Kamu bisa langsung memilih jam dan melakukan reservasi bebas antre di [Kalender Ketersediaan](/calendar)."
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
    llm_result = await try_llm_call(session_id, cleaned_msg, classified_intent=ml_intent)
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
            "2. Melacak status pengerjaan servis (sebutkan nomor nota seperti `SRV-2026-0042`)\n"
            "3. Menjawab pertanyaan seputar tarif, garansi, dan SOP di [Halaman FAQ](/faq)\n\n"
            "Jika kamu ingin terhubung langsung dengan tim staf kami, silakan ketik **'0'** ya!"
        ),
        "intent": "OUT_OF_SCOPE",
        "handoffTriggered": False,
    }
