# Codeva ServiceHub — Data Science & AI Model Integration Handoff

> **Dokumen Serah-Terima Model untuk Tim Fullstack (Engineering Handoff)**  
> Tanggal Rilis: 7 November 2026  
> Tim: Data Science & AI Workstream  
> Status Artefak: `EXPERIMENTAL` (Dilatih pada curated synthetic dataset untuk validasi arsitektur dan antarmuka inferensi).

---

## 1. Ikhtisar Artefak Model

Semua model diekspor sebagai Scikit-Learn `Pipeline` mandiri (*self-contained*) menggunakan `joblib`. Komponen preprocessing teks (`TfidfVectorizer`) atau fitur tabel (`ColumnTransformer` dengan `OneHotEncoder` & `StandardScaler`) sudah tertanam (*embedded*) di dalam file `.joblib`, sehingga tim Fullstack **tidak perlu mereplikasi logika normalisasi secara manual di sisi backend**.

### 1.1. Lokasi Berkas Artefak

| Model | Lokasi Lokal (Repository) | Lokasi Runtime Google Colab | Arsip ZIP |
|---|---|---|---|
| **Intent Classifier** | `data-science/artifacts/intent_classifier/intent_classifier.joblib` | `/content/model/intent_classifier/intent_classifier.joblib` | `intent_classifier.zip` |
| **Service Duration** | `data-science/artifacts/service_duration/service_duration_model.joblib` | `/content/model/service_duration/service_duration_model.joblib` | `service_duration_model.zip` |
| **Service Demand** | `data-science/artifacts/service_demand/service_demand_model.joblib` | `/content/model/service_demand/service_demand_model.joblib` | `service_demand_model.zip` |
| **Sparepart Demand**| `data-science/artifacts/sparepart_demand/sparepart_demand_model.joblib` | `/content/model/sparepart_demand/sparepart_demand_model.joblib` | `sparepart_demand_model.zip` |

Setiap direktori model juga menyertakan:
- `metadata.json`: Kontrak fitur, algoritma, tanggal pelatihan, dan keterbatasan.
- `evaluation.json`: Metrik evaluasi terstruktur (Akurasi, F1, MAE, RMSE, WAPE).
- `README.md`: Dokumentasi singkat model.

---

## 2. Dependensi Runtime Inferensi

Layanan backend Python (FastAPI pada `services/ai/`) memerlukan dependensi berikut:
```text
scikit-learn>=1.4.0,<2.0.0
joblib>=1.3.0,<2.0.0
numpy>=1.26.0,<2.0.0
pandas>=2.1.0,<3.0.0
```

---

## 3. Spesifikasi Teknis Model

### 3.1. Model Intent Classifier (NLP)

- **Tugas**: Mengklasifikasikan pesan teks pelanggan ke dalam 6 kategori intent operasional.
- **Versi**: `1.0.0` (Algoritma: `LinearSVC` dengan `TfidfVectorizer(ngram_range=(1,2))`).
- **Metrik Uji**: Macro F1: `0.9089`, Accuracy: `0.9083`.
- **Taksonomi 6 Kelas Intent**:
  1. `INFO_SERVICE`: Pertanyaan tarif servis, upgrade SSD/RAM, repasta thermal, ketersediaan komponen.
  2. `TRACKING`: Pertanyaan status pengerjaan nota servis (contoh: `SRV-2026-0042`).
  3. `COMPLAINT`: Keluhan baut kendor, kipas bising pasca-servis, komplain garansi.
  4. `HUMAN_HANDOFF`: Permintaan berbicara langsung dengan staf/teknisi manusia (termasuk kode `'0'` atau `'admin'`).
  5. `GENERAL_FAQ`: Jam operasional, alamat toko, metode bayar (QRIS/Transfer), kebijakan segel.
  6. `OUT_OF_SCOPE`: Pertanyaan di luar servis laptop/komputer.

#### Skema Input & Output
- **Input**: Array string teks mentah bahasa Indonesia: `List[str]` (contoh: `["Bisa cek nota SRV-2026-0042?"]`)
- **Output**: Array string label intent: `numpy.ndarray[str]` (contoh: `array(['TRACKING'])`)

#### Contoh Kode Inferensi Backend
```python
import joblib

# Muat pipeline resmi
model = joblib.load("data-science/artifacts/intent_classifier/intent_classifier.joblib")

# Inferensi langsung dari teks pelanggan (preprocessing tertanam di pipeline)
user_message = "Berapa biaya instal ulang windows dan bersihin kipas laptop?"
predicted_intent = model.predict([user_message])[0]

print("Intent:", predicted_intent)
# Output: INFO_SERVICE
```

---

### 3.2. Model Service Duration Regression

- **Tugas**: Memprediksi durasi aktif pengerjaan teknisi dalam satuan menit (`duration_minutes`).
- **Versi**: `1.0.0` (Algoritma: `Ridge` / `ColumnTransformer`).
- **Metrik Uji**: MAE: `9.00` menit, RMSE: `10.99` menit, R²: `0.8434`.
- **Pencegahan Kebocoran (Anti-Leakage)**: Model hanya menerima variabel yang diketahui saat perangkat diterima.

#### Skema Fitur Input (DataFrame / Dictionary)
| Kolom | Tipe Data | Nilai yang Diizinkan / Contoh |
|---|---|---|
| `device_type` | `String` | `'Gaming Laptop'`, `'Ultrabook/Office Laptop'`, `'MacBook'`, `'Desktop PC'` |
| `device_brand` | `String` | `'Asus'`, `'Lenovo'`, `'Acer'`, `'HP'`, `'Dell'`, `'Apple'`, `'MSI'`, `'Lainnya'` |
| `service_category_code` | `String` | `'CLEANING_THERMAL'`, `'HARDWARE_REPAIR'`, `'OS_SOFTWARE'`, `'DIAGNOSTIC'` |
| `service_tier` | `String` | `'Starter'`, `'Next Package'`, `'Performance'`, `'Standard'` |
| `service_location` | `String` | `'In-Store'`, `'On-Site'` |
| `has_hardware_replacement` | `Integer` | `0` (jasa saja) atau `1` (ada penggantian komponen) |
| `device_age_years` | `Float` | Usia perangkat dalam tahun (misal: `2.5`) |
| `reported_issue_length` | `Integer` | Panjang karakter keluhan pelanggan (misal: `45`) |

#### Contoh Kode Inferensi Backend
```python
import joblib
import pandas as pd

model = joblib.load("data-science/artifacts/service_duration/service_duration_model.joblib")

payload = pd.DataFrame([{
    "device_type": "Gaming Laptop",
    "device_brand": "Asus",
    "service_category_code": "CLEANING_THERMAL",
    "service_tier": "Next Package",
    "service_location": "In-Store",
    "has_hardware_replacement": 0,
    "device_age_years": 2.0,
    "reported_issue_length": 35
}])

predicted_minutes = float(model.predict(payload)[0])
print(f"Estimasi durasi: {predicted_minutes:.1f} menit")
# Output: ~80.4 menit
```

---

### 3.3. Model Service Demand Forecasting

- **Tugas**: Memproyeksikan jumlah order servis per kategori per hari untuk alokasi teknisi dan slot kalender.
- **Versi**: `1.0.0` (Algoritma: `HistGradientBoostingRegressor`).
- **Metrik Uji**: MAE: `1.512` unit, RMSE: `2.066` unit, WAPE: `37.62%` (Evaluasi pada test set Jan-Mar 2026).

#### Skema Fitur Input (DataFrame)
| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `service_category` | `String` | `'CLEANING_THERMAL'`, `'HARDWARE_REPAIR'`, `'OS_SOFTWARE'`, `'DIAGNOSTIC'` |
| `academic_phase` | `String` | `'SEMESTER_START_RUSH'`, `'EXAM_PERIOD'`, `'SEMESTER_BREAK'`, `'REGULAR_SEMESTER'` |
| `day_of_week` | `Integer` | `0` (Senin) s/d `6` (Minggu) |
| `is_weekend` | `Integer` | `1` jika Jumat/Sabtu/Minggu, `0` lainnya |
| `is_holiday` | `Integer` | `1` jika libur nasional, `0` jika hari biasa |
| `promo_active` | `Integer` | `1` jika sedang ada promo awal bulan, `0` jika tidak |
| `lag_1_day` | `Integer` | Volume order kategori tersebut kemarin |
| `lag_7_days` | `Integer` | Volume order kategori tersebut 7 hari yang lalu |
| `rolling_mean_7d` | `Float` | Rata-rata order 7 hari terakhir kategori tersebut |

#### Contoh Kode Inferensi Backend
```python
import joblib
import pandas as pd
import numpy as np

model = joblib.load("data-science/artifacts/service_demand/service_demand_model.joblib")

sample_day = pd.DataFrame([{
    "service_category": "CLEANING_THERMAL",
    "academic_phase": "SEMESTER_START_RUSH",
    "day_of_week": 5,
    "is_weekend": 1,
    "is_holiday": 0,
    "promo_active": 1,
    "lag_1_day": 8,
    "lag_7_days": 7,
    "rolling_mean_7d": 6.5
}])

pred_count = max(0.0, float(model.predict(sample_day)[0]))
print(f"Proyeksi order: {pred_count:.1f} unit")
```

---

### 3.4. Model Sparepart Demand Forecasting

- **Tugas**: Memproyeksikan konsumsi mingguan komponen suku cadang (*weekly units demanded*) untuk peringatan restock dan pencegahan *stockout*.
- **Versi**: `1.0.0` (Algoritma: `GradientBoostingRegressor`).
- **Metrik Uji**: MAE: `3.191` unit, RMSE: `4.344` unit, WAPE: `15.74%`.

#### Skema Fitur Input (DataFrame)
| Kolom | Tipe Data | Keterangan |
|---|---|---|
| `part_sku` | `String` | Kode SKU (contoh: `'SP-THM-01'`, `'SP-SSD-01'`, `'SP-BAT-01'`) |
| `sparepart_category` | `String` | Kategori komponen (`'Thermal Paste & Compound'`, `'SSD Storage'`, dll.) |
| `current_stock_level` | `Integer` | Stok fisik saat ini di toko |
| `lead_time_days` | `Integer` | Estimasi waktu pengiriman distributor (hari) |
| `historical_consumption_4w` | `Integer` | Total unit terpakai dalam 4 pekan sebelumnya |

#### Contoh Kode Inferensi Backend
```python
import joblib
import pandas as pd

model = joblib.load("data-science/artifacts/sparepart_demand/sparepart_demand_model.joblib")

sample_sku = pd.DataFrame([{
    "part_sku": "SP-THM-01",
    "sparepart_category": "Thermal Paste & Compound",
    "current_stock_level": 15,
    "lead_time_days": 3,
    "historical_consumption_4w": 48
}])

pred_weekly_units = max(0.0, float(model.predict(sample_sku)[0]))
print(f"Kebutuhan sepekan: {pred_weekly_units:.1f} unit")
```

---

## 4. Batasan & Panduan Integrasi (Production Guidance)

1. **Status Sintetis**:
   Model durasi, demand, dan sparepart dilatih pada dataset sintetis berdasar asumsi operasional wajar (*Zero PII*). Nilai proyeksi disarankan ditampilkan dengan label indikator *"Estimasi Rekomendasi AI"* pada dashboard admin.
2. **Fallback Intent Ambigu**:
   Untuk percakapan panjang atau bernada ambigu di chatbot pelanggan, sistem dapat melakukan fallback ke modul reasoning LLM jika skor keyakinan (*confidence threshold*) di bawah ambang batas yang ditentukan.
3. **Kerahasiaan Data**:
   Jangan pernah menyimpan nomor telepon atau identitas pribadi pelanggan ke dalam fitur masukan model.
