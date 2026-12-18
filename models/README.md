# Model AI

Model ML Codeva ServiceHub, dilatih tim AE & DS dengan scikit-learn. Detail data dan evaluasi model intent/sentimen: [`ai-engineering/README.md`](../ai-engineering/README.md). Detail artefak forecasting: [`data-science/artifacts/README.md`](../data-science/artifacts/README.md).

## Daftar Berkas

| Berkas | Fungsi |
| :--- | :--- |
| `intent_classifier.joblib` | Intent 5 label, untuk routing chat |
| `sentiment_classifier.joblib` | Sentimen positif/negatif untuk komplain |
| `service_duration_model.joblib` | Estimasi durasi servis |
| `service_demand_model.joblib` | Forecast demand servis |
| `sparepart_demand_model.joblib` | Forecast demand sparepart |

## Unduh (Alternatif)

Berkas model sudah tersedia di folder ini dan **dibundel di dalam image `codeva-api` & `codeva-ai`**, jadi tidak perlu langkah manual untuk menjalankan via Docker Compose. Jika perlu mengunduh ulang dari Google Drive:

[Folder model di Google Drive](https://drive.google.com/drive/folders/1H3mW2Pzzy3cr0SWf0Yky0xI0Jjw7WQMS?usp=sharing) (akses: `capstone@student.devacademy.id`)

Letakkan hasil unduhan di folder `models/` dengan nama file seperti tabel di atas.

## Memuat Model Secara Lokal

Butuh scikit-learn 1.6.1. Jalankan dari `services/ai` (model intent memakai preprocessing dari folder itu):

```bash
cd services/ai
pip install -r requirements.txt
python -c "import joblib; m = joblib.load('../../models/intent_classifier.joblib'); print(m.predict(['garansi berapa lama?']))"
```

Di aplikasi, model dimuat otomatis oleh container `codeva_ai` dan `codeva_api`. Untuk override dengan folder lokal, buka komentar volume `./models:/app/models:ro,z` di `compose.full.yaml` atau `compose.yaml`.
