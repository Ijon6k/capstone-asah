# Kontrak API AI Service (`codeva_ai`)

Semua endpoint wajib header `X-Internal-Service-Key` (nilai = `INTERNAL_SERVICE_KEY`). Tanpa/salah → `403`.
Dokumentasi interaktif (Swagger UI): `http://<host>:<port-ai>/docs`, skema OpenAPI: `/openapi.json`.

> **Status:** disusun dari kode AI service dan dicocokkan dengan pemanggil di repo FS (`chatController.ts`, `whatsappWebhookController.ts`): request `/api/v1/chat/process` dan pemakaian `data.reply` + `data.handoffTriggered` sesuai. Repo FS **tidak punya dokumen kontrak** sendiri; kesepakatan lisan/tertulis dengan FS tetap perlu dikonfirmasi.
>
> **Timeout:** backend WhatsApp membatalkan panggilan AI setelah 25 detik, maka satu percobaan LLM dibatasi `LLM_TIMEOUT_SECONDS` (default 15) dan totalnya, termasuk cadangan Gemini, dibatasi `LLM_TOTAL_TIMEOUT_SECONDS` (default 18).
>
> **Sentimen:** pada route `complaint`, `data` juga berisi `sentiment` dan `sentimentConfidence`. Backend FS saat ini belum menyimpan atau menampilkannya.

## POST `/chat/process`
Request: `{"sessionId": "string", "message": "string", "channel": "WEBCHAT|WHATSAPP"}`
Response `200`: `{"success": true, "data": {reply, intent, mlIntent, confidence, route, source, handoffTriggered, ...}}`

| Field `data` | Arti |
|---|---|
| `mlIntent` / `confidence` | label & probabilitas terkalibrasi model intent (5 kelas) |
| `route` | keputusan routing (`other` = ditolak gerbang di luar konteks; `symptom_inquiry` = model menebak komplain tetapi pesan hanya menyebut gejala perangkat, tanpa handoff) |
| `source` | asal jawaban: data backend, knowledge/RAG, LLM, `clarification`, dst. |
| `handoffTriggered` | true bila pelanggan minta admin (aturan regex) atau route = `complaint`. Tidak membuat tiket komplain di backend |
| `degraded`, `errorCode` | ada hanya bila terjadi galat; `AI_INTERNAL_ERROR` = galat tak terduga (detail di log server) |

Kegagalan LLM (timeout / kuota / error) tidak melempar 5xx: balasan jatuh ke jawaban knowledge/ramah dan `source` menandai kondisinya.

## POST `/predict-intent` (alias `/models/intent/predict`)
Request: `{"text": "1..1500 karakter"}`
Response: `{"success": true, "data": {"intent", "confidence", "probabilities", "classes", "inference_time_ms", "above_threshold"}}`
Kelas: `service_status`, `service_information`, `technician_availability`, `complaint`, `other`. `above_threshold` = `confidence >= INTENT_CONFIDENCE_THRESHOLD` (0.55).

## POST `/models/sentiment/predict`
Request: `{"text": "..."}` → `{"success", "data": {sentiment ("positif"/"negatif"), confidence, probabilities, ...}}`. Eksperimental (data sintetis).

## GET `/models/status` · GET `/rag/diagnostics` · POST `/rag/search`
Status model, mode retrieval (`vector`/`lexical`), dan pencarian SOP: `{"query", "top_k"=3, "min_similarity"=0.20}`.

## POST `/shop-assistant/chat`
Asisten admin toko (milik tim FS): `{"messages": [...], "tools": [...], "role": "admin"}`.

## Kode error
| Kode | Penyebab |
|---|---|
| 403 | header `X-Internal-Service-Key` hilang/salah |
| 422 | body tidak valid (teks kosong, > 1500 karakter, field wajib hilang) |
| 200 + `degraded:true` | galat internal tertangani; backend boleh menampilkan `reply` apa adanya |
