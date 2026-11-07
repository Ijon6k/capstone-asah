# Model Sparepart Demand Forecasting — Codeva ServiceHub

## Spesifikasi Model
- **Nama Model**: `sparepart_demand_model`
- **Versi**: `1.0.0` (Status: `EXPERIMENTAL`)
- **Algoritma**: `GradientBoosting`
- **Target**: `weekly_consumption` (Unit konsumsi mingguan)
- **Performa Uji**: MAE = 3.191 unit, WAPE = 15.74%

## Fitur Input yang Diharapkan
- Kategorikal: `['part_sku', 'sparepart_category']`
- Numerikal: `['current_stock_level', 'lead_time_days', 'historical_consumption_4w']`

## Contoh Inferensi Standalone
```python
import joblib
import pandas as pd
model = joblib.load('sparepart_demand_model.joblib')
sample_part = pd.DataFrame([{
    'part_sku': 'SP-THM-01',
    'sparepart_category': 'Thermal Paste & Compound',
    'current_stock_level': 12,
    'lead_time_days': 3,
    'historical_consumption_4w': 40
}])
pred_units = model.predict(sample_part)[0]
print(f'Proyeksi kebutuhan mingguan: {pred_units:.1f} unit')
```
