# Model Intent Classifier — Codeva ServiceHub

## Spesifikasi Model
- **Nama Model**: `intent_classifier`
- **Versi**: `1.0.0` (Status: `EXPERIMENTAL`)
- **Algoritma**: `LinearSVC` dengan `TfidfVectorizer(ngram_range=(1,2))`
- **Evaluasi**: Macro F1: 0.9089, Akurasi: 0.9083

## Kelas yang Didukung (6 Kelas)
1. `INFO_SERVICE`
2. `TRACKING`
3. `COMPLAINT`
4. `HUMAN_HANDOFF`
5. `GENERAL_FAQ`
6. `OUT_OF_SCOPE`

## Contoh Inferensi Standalone
```python
import joblib
model = joblib.load('intent_classifier.joblib')
prediction = model.predict(['mau tanya tarif ganti pasta mx4 brp kak'])[0]
print(prediction) # -> INFO_SERVICE
```
