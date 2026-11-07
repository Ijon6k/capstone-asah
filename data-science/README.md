# Lingkungan Data Science & Machine Learning Codeva ServiceHub

Modul ini mewadahi seluruh eksperimen analitik data, pembersihan korpus teks bahasa Indonesia, dan pembuatan baseline model klasifikasi intent pelanggan.

---

## 1. Alur Kerja Google Colab
Seluruh alur kerja eksperimen terkonsolidasi dalam **satu notebook utama**:
👉 **`notebooks/codeva_ds_ml.ipynb`**

Notebook ini mencakup 22 seksi berurutan:
1. Pendahuluan Proyek
2. Tujuan Eksperimen
3. Sumber Dataset
4. Pengaturan Lingkungan (Colab Setup)
5. Pemuatan Dataset (Drive / Upload / Inline Fallback)
6. Validasi Integritas Data
7. Penilaian Kualitas Data
8. Analisis Data Eksploratif (EDA)
9. Pembersihan Teks Bahasa Indonesia
10. Rekayasa Fitur (TF-IDF N-Gram)
11. Definisi Target Intent
12. Pembagian Data (Stratified Train/Val/Test Split)
13. Model Baseline (Multinomial Naive Bayes)
14. Eksperimen Model (Logistic Regression & LinearSVC)
15. Evaluasi Kinerja (Precision, Recall, Macro F1)
16. Analisis Kesalahan (Confusion Matrix & Misclassified Samples)
17. Pemilihan Model Terbaik
18. Ekspor Artefak Model (`.joblib` & `.json`)
19. Pemuatan Artefak Model
20. Demonstrasi Inferensi
21. Kesimpulan Eksperimen
22. Keterbatasan & Rencana Lanjutan

---

## 2. Struktur Modul Python Reusable (`src/`)
Kode produksi yang dapat digunakan kembali dipisahkan ke dalam folder `src/`:
- `src/preprocessing/text_cleaner.py`: Normalisasi slang dan pembersihan karakter non-alfanumerik.
- `src/training/trainer.py`: Pipeline pelatihan scikit-learn.
- `src/evaluation/metrics.py`: Penghitung metrik F1-score dan confusion matrix.
- `src/inference/predictor.py`: Kelas inferensi terpisah dari dependensi notebook.
