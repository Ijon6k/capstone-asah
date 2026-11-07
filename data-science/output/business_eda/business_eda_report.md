# Codeva ServiceHub — Business Exploratory Data Analysis Report

## 1. Ringkasan Eksekutif
- **Periode Analisis**: September 2025 (Catatan Transaksi Pemilik Terverifikasi).
- **Total Sampel Layanan**: 33 transaksi valid.
- **Kepatuhan Privasi**: 100% Zero-PII (Nomor telepon, email, dan alamat rumah disanitasi).

## 2. Temuan Kunci Operasional
1. **Dominasi Layanan**: Layanan pembersihan dan penggantian pasta termal (*Cleaning Repasta*) mendominasi operasional (28 order, 84.8%).
2. **Preferensi Thermal Paste**: Pelanggan paling banyak memilih pasta segmen performa seperti Arctic MX-6 dan Maxtor.
3. **Geografi Permintaan**: Sebaran order berpusat di area Depok dan sekitar kampus (Universitas Gunadarma & UIN), dengan kombinasi layanan konter dan servis panggilan (*on-site*).
4. **Finansial**: Rata-rata total estimasi biaya servis adalah Rp270,455 dengan median Rp250,000.

## 3. Keterbatasan Data & Rekomendasi
- **Ketiadaan Timestamp Durasi**: Dataset saat ini tidak mencatat waktu selesai pengerjaan teknisi sehingga durasi riil tidak dapat dihitung dari dataset ini.
- **Rekomendasi Digitalisasi**: Sistem ServiceHub booking perlu mewajibkan teknisi menekan tombol *'Mulai Servis'* dan *'Selesai Servis'* untuk mengumpulkan data durasi riil bagi pelatihan model regresi waktu.
