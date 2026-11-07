# Repositori Artefak Model (Model Artifacts)

Direktori ini digunakan untuk menyimpan artefak model terlatih dari eksperimen Data Science (seperti file `.joblib` atau `.json`).

## 1. Aturan Penyimpanan
- File biner `.joblib` hasil pelatihan diekspor ke direktori ini secara lokal dan dieksklusikan dari Git via `.gitignore` untuk mencegah pembengkakan ukuran repositori.
- Setiap rilis artefak wajib menyertakan file metadata `model_metadata.json` yang mendokumentasikan:
  - Versi model (contoh: `v1.0.0-linearsvc`)
  - Tanggal dan lingkungan eksekusi (Colab / Lokal)
  - Skor Macro F1 pada test set
  - Hash dataset latih
