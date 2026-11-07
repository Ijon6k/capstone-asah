# Production Model Artifacts

Direktori ini digunakan untuk meletakkan berkas model biner machine learning hasil pelatihan untuk inferensi di lingkungan produksi.

## Struktur Berkas
- `intent_classifier.joblib`: Model inferensi klasifikasi maksud pesan obrolan pelanggan.
- `service_duration_model.joblib`: Model prediksi estimasi durasi servis laptop.
- `service_demand_model.joblib`: Model peramalan volume servis harian/mingguan.
- `sparepart_demand_model.joblib`: Model peramalan kebutuhan stok suku cadang.

*Catatan: Berkas biner `.joblib` dikecualikan dari Git melalui `.gitignore`. Letakkan berkas model hasil training ke folder ini, dan container `codeva_ai` akan membaca secara langsung via volume mount `/app/models`.*
