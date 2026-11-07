# Dokumentasi Dataset Data Science Codeva ServiceHub

## 1. Kebijakan Privasi Data & Zero PII
- **Kepatuhan Privasi**: Direktori ini dilarang memuat data pribadi riil (nama lengkap pelanggan, nomor telepon, alamat rumah, atau nota servis produksi asli).
- **Sumber Data**: Dataset yang disediakan adalah **dataset sintetis terkurasi** (*curated benchmark dataset*) yang dirancang khusus untuk memodelkan pesan percakapan pelanggan servis laptop dan komputer di Indonesia.

---

## 2. Struktur Direktori Dataset
- `raw/`: Tempat menyimpan file data mentah jika mengunggah data dari Google Drive atau file eksternal. File `.csv` atau `.json` mentah lokal diabaikan oleh `.gitignore`.
- `processed/`: File dataset hasil pembersihan dan anotasi standar:
  - `intent_benchmark_dataset.csv`: 60 contoh kalimat berlabel untuk 6 kelas intent utama.
