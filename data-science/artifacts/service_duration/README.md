# Model Service Duration Regression — Codeva ServiceHub

## Spesifikasi Model
- **Nama Model**: `service_duration_model`
- **Versi**: `1.0.0` (Status: `EXPERIMENTAL`)
- **Algoritma**: `Ridge`
- **Target**: `actual_duration_minutes` (Menit pengerjaan teknisi)
- **Performa**: MAE = 9.0 menit, R2 = 0.8434

## Fitur Input yang Diharapkan
- Kategorikal: `['device_type', 'device_brand', 'service_category_code', 'service_tier', 'service_location']`
- Numerikal: `['has_hardware_replacement', 'device_age_years', 'reported_issue_length']`

## Contoh Inferensi Standalone
```python
import joblib
import pandas as pd
model = joblib.load('service_duration_model.joblib')
sample_input = pd.DataFrame([{
    'device_type': 'Gaming Laptop',
    'device_brand': 'Asus',
    'service_category_code': 'CLEANING_THERMAL',
    'service_tier': 'Next Package',
    'service_location': 'In-Store',
    'has_hardware_replacement': 0,
    'device_age_years': 2.5,
    'reported_issue_length': 35
}])
est_minutes = model.predict(sample_input)[0]
print(f'Estimasi durasi: {est_minutes:.1f} menit')
```
