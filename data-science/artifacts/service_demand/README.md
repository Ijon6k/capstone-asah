# Model Service Demand Forecasting — Codeva ServiceHub

## Spesifikasi Model
- **Nama Model**: `service_demand_model`
- **Versi**: `1.0.0` (Status: `EXPERIMENTAL`)
- **Algoritma**: `HistGradientBoosting`
- **Target**: `demand_count` (Volume order servis per kategori per hari)
- **Performa Uji**: MAE = 1.512, WAPE = 37.62%

## Fitur Input yang Diharapkan
- Kategorikal: `['service_category', 'academic_phase']`
- Numerikal: `['day_of_week', 'is_weekend', 'is_holiday', 'promo_active', 'lag_1_day', 'lag_7_days', 'rolling_mean_7d']`

## Contoh Inferensi Standalone
```python
import joblib
import pandas as pd
model = joblib.load('service_demand_model.joblib')
sample_day = pd.DataFrame([{
    'service_category': 'CLEANING_THERMAL',
    'academic_phase': 'SEMESTER_START_RUSH',
    'day_of_week': 5,
    'is_weekend': 1,
    'is_holiday': 0,
    'promo_active': 1,
    'lag_1_day': 7,
    'lag_7_days': 6,
    'rolling_mean_7d': 5.8
}])
pred_count = model.predict(sample_day)[0]
print(f'Proyeksi order: {pred_count:.1f} unit')
```
