# Dokumentasi Dataset Sintetis Data Science Codeva ServiceHub

> **PERNYATAAN RESMI DATA SINTETIS (SYNTHETIC DATA DESIGNATION):**
> Seluruh dataset yang berada di dalam direktori `data-science/datasets/synthetic/` adalah **DATA SINTETIS PROSEDURAL** yang dibangkitkan secara komputasional (*procedurally generated*) menggunakan generator deterministik berbasis Python (`SEED = 42`).
>
> **DATASET INI BUKAN MERUPAKAN DATA HISTORIS OPERASIONAL RIIL CODEVA DAN TIDAK BERASAL DARI REKAM JEJAK PELANGGAN ATAU KEUANGAN PRODUKSI.**
> Dataset ini dirancang untuk keperluan benchmark model, pengujian pipeline inferensi, dan validasi eksperimental notebook Data Science tanpa melibatkan data pribadi sensitif (*Zero PII*). Dataset operasional asli dari pemilik toko (*Owner CSV*: `JADWAL SERVICE SEPTEMBER 2025.csv`) disimpan terpisah dan tidak dimodifikasi.

---

## 1. Ikhtisar Dataset Sintetis

Direktori ini menyediakan empat berkas dataset sintetis untuk empat tugas pemodelan spesifik:

| Nama Berkas | Kasus Penggunaan (Use Case) | Jumlah Baris | Target Prediksi | Tipe Tugas ML | Notebook Terkait |
|---|---|---|---|---|---|
| `intent_synthetic.csv` | Klasifikasi Niat Percakapan CS | 600 baris | `intent` (6 kelas) | Multi-Class Text Classification | `02_intent_classification.ipynb` / `codeva_ds_ml.ipynb` |
| `service_duration_synthetic.csv` | Estimasi Durasi Servis Aktual | 1.200 baris | `actual_duration_minutes` (Float) | Regression | `03_service_duration_regression.ipynb` |
| `service_demand_synthetic.csv` | Peramalan Beban Layanan Harian | 3.284 baris | `demand_count` (Integer) | Time-Series Forecasting | `04_service_demand_forecasting.ipynb` |
| `sparepart_demand_synthetic.csv` | Peramalan Kebutuhan Suku Cadang | 5.747 baris | `units_demanded` (Integer) | Time-Series Forecasting | `05_sparepart_demand_forecasting.ipynb` |

---

## 2. Spesifikasi Rinci Setiap Dataset

### 2.1. `intent_synthetic.csv`
- **Tujuan**: Melatih dan mengevaluasi model klasifikasi intent pesan teks pelanggan dalam bahasa Indonesia untuk triage percakapan CS otomatis (membedakan pertanyaan tarif, pelacakan nota servis, keluhan, permintaan staf manusia, FAQ operasional, dan pertanyaan di luar konteks).
- **Notebook Target**: `data-science/notebooks/02_intent_classification.ipynb` & `data-science/notebooks/codeva_ds_ml.ipynb`.
- **Target Prediksi**: `intent` (Kategorikal: 6 kelas, distribusi seimbang 100 baris per kelas).
- **Skema Kolom**:
  | Kolom | Tipe Data | Nullable | Keterangan |
  |---|---|---|---|
  | `text` | `String` | No | Teks pesan atau pertanyaan pelanggan dalam bahasa Indonesia sehari-hari. |
  | `intent` | `String` | No | Label kelas ground-truth (6 kelas target). |
- **Taksonomi 6 Kelas Intent (100 baris per kelas, total 600 baris)**:
  1. `INFO_SERVICE` (100): Pertanyaan estimasi biaya perbaikan, ketersediaan komponen, upgrade RAM/SSD, merek pasta pendingin, dan jasa cleaning.
  2. `TRACKING` (100): Pertanyaan progres atau status pengerjaan tiket servis (termasuk variasi format nota sintetis `SRV-2026-xxxx`).
  3. `COMPLAINT` (100): Ungkapan keluhan pengerjaan teknisi, klaim garansi, baut kendor/hilang, kipas bising pasca-servis, dan suhu tidak turun.
  4. `HUMAN_HANDOFF` (100): Permintaan berbicara langsung dengan staf admin/teknisi manusia (termasuk kode angka `0`).
  5. `GENERAL_FAQ` (100): Pertanyaan umum terkait jam buka, lokasi workshop (Depok / dekat Universitas Gunadarma Kampus D/E), metode bayar (QRIS/Transfer/Tunai), dan aturan segel toko.
  6. `OUT_OF_SCOPE` (100): Pertanyaan umum di luar domain servis komputer/laptop (resep masakan, cuaca, olahraga, astronomi, pengetahuan umum).
- **Metode & Reproduksibilitas**:
  - Dihasilkan dari korpus kalimat kurasi bahasa Indonesia informal/formal.
  - Pengacakan urutan baris dengan `random.seed(42)`.
  - **Deduplikasi 100%**: Nol kalimat berulang (`len(set(text)) == 600`).
  - **Zero PII**: Tidak menggunakan nama asli, nomor telepon asli, atau nota servis riil dari Owner CSV.

---

### 2.2. `service_duration_synthetic.csv`
- **Tujuan**: Melatih model regresi durasi perbaikan unit laptop/PC untuk memberikan estimasi waktu selesai yang realistis kepada pelanggan di portal booking dan pelacakan tiket ServiceHub.
- **Notebook Target**: `data-science/notebooks/03_service_duration_regression.ipynb`.
- **Target Prediksi**: `actual_duration_minutes` (dan alias `duration_minutes`). Durasi riil pengerjaan servis dalam satuan menit.
- **Skema Kolom & Nilai yang Diizinkan**:
  | Kolom | Tipe Data | Nilai yang Diizinkan / Rentang | Keterangan |
  |---|---|---|---|
  | `service_category` | `String` | `CLEANING_THERMAL`, `HARDWARE_REPAIR`, `OS_SOFTWARE`, `DIAGNOSTIC` | Kategori utama pekerjaan servis |
  | `service_category_code` | `String` | `CLEANING_THERMAL`, `HARDWARE_REPAIR`, `OS_SOFTWARE`, `DIAGNOSTIC` | Alias kategori untuk kompatibilitas pipeline notebook |
  | `device_type` | `String` | `Gaming Laptop`, `Ultrabook/Office Laptop`, `MacBook`, `Desktop PC` | Tipe form-factor perangkat |
  | `device_brand` | `String` | `Asus`, `Lenovo`, `Acer`, `HP`, `Dell`, `Apple`, `MSI` | Merek perangkat |
  | `service_tier` | `String` | `Starter`, `The Next`, `Performance`, `Standard` | Paket pasta pendingin (dari Owner CSV: Starter = Pad Biru, Next = Pad Abu, Performance = Thermal Putty) |
  | `service_location` | `String` | `In-Store`, `On-Site` | Lokasi pengerjaan (di konter toko vs servis panggilan) |
  | `parts_replaced_count`| `Integer` | `0` s/d `3` | Jumlah komponen suku cadang yang diganti |
  | `has_hardware_replacement` | `Integer` | `0` atau `1` | Indikator biner ada/tidaknya pergantian suku cadang |
  | `device_age_years` | `Float` | `0.5` s/d `7.0` | Usia perangkat dalam tahun |
  | `dust_severity` | `String` | `Light`, `Moderate`, `Heavy` | Tingkat ketebalan debu heatsink & kipas |
  | `technician_experience_years` | `Integer` | `1` s/d `8` | Pengalaman teknisi yang menangani (tahun) |
  | `reported_issue_length` | `Integer` | `18` s/d `75` | Panjang karakter keluhan pelanggan |
  | `actual_duration_minutes` | `Float` | `20.0` s/d `170.9` | **Target Utama Regresi**: Durasi servis aktual dalam menit |
  | `duration_minutes` | `Float` | `20.0` s/d `170.9` | Alias target untuk kompatibilitas notebook |
- **Logika Hubungan Fitur & Target**:
  - Durasi dasar: `HARDWARE_REPAIR` (~85 mnt) > `CLEANING_THERMAL` (~55 mnt) > `OS_SOFTWARE` (~50 mnt) > `DIAGNOSTIC` (~30 mnt).
  - Modifikasi perangkat: Laptop gaming (+20 mnt) dan MacBook (+18 mnt) membutuhkan waktu lebih lama karena kerumitan bongkar-pasang vapor chamber/baut pentalobe.
  - Modifikasi paket: Layanan `Performance` (+15 mnt) dan `The Next` (+10 mnt) memerlukan pemotongan dan aplikasi thermal putty/pad presisi.
  - Modifikasi lokasi: Layanan `On-Site` (+15 mnt) karena waktu setup meja kerja portabel dan pengecekan lingkungan pelanggan.
  - Modifikasi suku cadang: +15 mnt per komponen yang diganti.
  - Modifikasi usia: +2.5 mnt per tahun usia perangkat karena kerapuhan klip plastik dan baut dol.
  - Modifikasi teknisi: Pengalaman teknisi mengurangi waktu pengerjaan (-3 mnt/tahun pengalaman).
  - Variansi acak: Ditambahkan variansi Gaussian ($\sigma = 5.0$ mnt) untuk menghindari determinisme buatan (*anti-leakage*).

---

### 2.3. `service_demand_synthetic.csv`
- **Tujuan**: Peramalan deret waktu (*time-series forecasting*) beban layanan servis harian untuk perencanaan kapasitas teknisi mingguan dan penjadwalan antrean.
- **Notebook Target**: `data-science/notebooks/04_service_demand_forecasting.ipynb`.
- **Periode Historis**: `2024-01-01` s/d `2026-03-31` (821 hari kalender berurutan tanpa jeda).
- **Frekuensi Data**: Harian (*Daily granularity*). 4 kategori servis per hari $\rightarrow$ Total: 3.284 baris.
- **Urutan Data**: Wajib urut secara kronologis murni (*Strictly chronological, no shuffling*).
- **Target Prediksi**: `demand_count` (dan alias `service_count`). Jumlah unit servis yang masuk per kategori pada tanggal tersebut ($\ge 0$).
- **Skema Kolom**:
  | Kolom | Tipe Data | Keterangan |
  |---|---|---|
  | `date` | `String (YYYY-MM-DD)` | Tanggal kalender pencatatan permintaan |
  | `service_category` | `String` | Kategori layanan (`CLEANING_THERMAL`, `HARDWARE_REPAIR`, `OS_SOFTWARE`, `DIAGNOSTIC`) |
  | `demand_count` | `Integer` | **Target Utama Peramalan**: Volume unit servis ($\ge 0$) |
  | `service_count` | `Integer` | Alias target untuk kompatibilitas notebook |
  | `day_of_week` | `Integer` | Indeks hari (0 = Senin, ..., 6 = Minggu) |
  | `is_weekend` | `Integer` | Flag akhir pekan / hari beban tinggi (Jumat, Sabtu, Minggu = 1; lainnya = 0) |
  | `is_holiday` | `Integer` | Flag hari libur nasional Indonesia (1 jika libur nasional, 0 jika hari biasa) |
  | `academic_phase` | `String` | Fase kalender akademik mahasiswa (`SEMESTER_START_RUSH`, `EXAM_PERIOD`, `SEMESTER_BREAK`, `REGULAR_SEMESTER`) |
  | `promo_active` | `Integer` | Indikator kampanye promo awal bulan / tanggal gajian (1 jika aktif, 0 jika tidak) |
  | `lag_1_day` | `Integer` | Volume permintaan 1 hari sebelumnya pada kategori yang sama |
  | `lag_7_days` | `Integer` | Volume permintaan 7 hari sebelumnya pada kategori yang sama |
  | `rolling_mean_7d` | `Float` | Rata-rata bergerak volume permintaan 7 hari terakhir pada kategori yang sama |
- **Asumsi Musiman Domain**:
  - Konteks geografis outlet Codeva di dekat area kampus (Universitas Gunadarma Depok):
    - Puncak permintaan (*peak season*) terjadi pada awal semester perkuliahan (Februari-Maret dan September-Oktober), di mana mahasiswa berbondong-bondong membersihkan laptop sebelum perkuliahan aktif.
    - Penurunan permintaan terjadi pada masa ujian akhir semester (Januari dan Juni) karena laptop digunakan intensif untuk belajar.
  - Peningkatan volume di akhir pekan (Jumat s/d Minggu) sekitar 30%-45% lebih tinggi dibanding hari kerja tengah pekan.
  - Pertumbuhan bisnis organik tahunan (*organic trend*) sekitar ~12% per tahun dari 2024 ke 2026.

---

### 2.4. `sparepart_demand_synthetic.csv`
- **Tujuan**: Peramalan kebutuhan suku cadang dan bahan habis pakai servis untuk manajemen inventaris, pencegahan kehabisan stok (*stockout*), dan peringatan restock tepat waktu (*safety stock alert*).
- **Notebook Target**: `data-science/notebooks/05_sparepart_demand_forecasting.ipynb`.
- **Periode Historis**: `2024-01-01` s/d `2026-03-31` (821 hari kalender berurutan).
- **Frekuensi Data**: Harian (*Daily*). 7 kategori suku cadang per hari $\rightarrow$ Total: 5.747 baris.
- **Urutan Data**: Wajib urut secara kronologis murni (*Strictly chronological, no shuffling*).
- **Target Prediksi**: `units_demanded` (dan turunan `weekly_consumption`). Jumlah unit barang yang dipakai/terjual ($\ge 0$).
- **Skema Kolom**:
  | Kolom | Tipe Data | Keterangan |
  |---|---|---|
  | `date` | `String (YYYY-MM-DD)` | Tanggal kalender kebutuhan barang |
  | `part_sku` | `String` | Kode SKU sintetis per kategori (contoh: `SP-THM-01`, `SP-SSD-01`) |
  | `sparepart_category` | `String` | Kategori suku cadang atau bahan habis pakai (7 kategori) |
  | `part_category` | `String` | Alias kategori untuk kompatibilitas notebook |
  | `units_demanded` | `Integer` | **Target Utama**: Jumlah unit barang yang terpakai pada tanggal tersebut ($\ge 0$) |
  | `weekly_consumption` | `Integer` | Akumulasi pemakaian 7 hari terakhir (Target peramalan mingguan notebook) |
  | `stock_available` | `Integer` | Snapshot ketersediaan stok fisik di etalase toko |
  | `current_stock_level` | `Integer` | Alias ketersediaan stok untuk kompatibilitas notebook |
  | `lead_time_days` | `Integer` | Estimasi waktu tunggu pemesanan ulang dari distributor ke toko (2-7 hari) |
  | `unit_cost_idr` | `Integer` | Rata-rata harga modal barang dalam Rupiah (Rp45.000 s/d Rp550.000) |
  | `is_weekend` | `Integer` | Flag akhir pekan (1 = Jumat-Minggu, 0 = Senin-Kamis) |
  | `historical_consumption_4w` | `Integer` | Akumulasi konsumsi 28 hari (4 pekan) sebelumnya |
- **7 Kategori Suku Cadang yang Disediakan**:
  1. `Thermal Paste & Compound` (Arctic MX-4/6, Maxtor CTG8/10, Grizzly Kryonaut, Noctua NT-H2)
  2. `Thermal Pad & Putty` (Honeywell PTM7950, silicone pad 0.5-1.5mm, K5 Pro putty)
  3. `SSD Storage` (NVMe M.2 256GB/512GB/1TB, SATA SSD)
  4. `RAM Memory` (SODIMM DDR4/DDR5 8GB/16GB)
  5. `Cooling Fans` (Kipas blower laptop Asus/MSI/Acer/Lenovo)
  6. `Laptop Battery` (Baterai tanam OEM/Original)
  7. `Keyboards & Display Panels` (Keyboard pengganti & panel LCD)
- **Asumsi Permintaan**:
  - `Thermal Paste` dan `Thermal Pad` memiliki konsumsi harian stabil berbanding lurus dengan kuantitas servis `CLEANING_THERMAL`.
  - `SSD Storage` dan `RAM Memory` mengalami lonjakan kebutuhan musiman pada awal semester perkuliahan (kebutuhan upgrade kapasitas mahasiswa).
  - `Cooling Fans`, `Laptop Battery`, dan `Keyboards & Display Panels` memiliki pola kebutuhan sporadis (*intermittent demand*) dengan lead-time pengadaan distributor 5-7 hari.

---

## 3. Matriks Kompatibilitas Notebook & Pemetaan Skema

| Notebook | File Dataset yang Dibutuhkan | Fitur yang Diharapkan Notebook | Kolom Tersedia di Dataset Sintetis | Status Kompatibilitas |
|---|---|---|---|---|
| `02_intent_classification.ipynb` & `codeva_ds_ml.ipynb` | `intent_synthetic.csv` | `text`, `intent` | `text`, `intent` | **100% Cocok Sempurna** (Zero mismatch) |
| `03_service_duration_regression.ipynb` | `service_duration_synthetic.csv` | `device_type`, `device_brand`, `service_category_code`, `has_hardware_replacement`, `device_age_years`, `reported_issue_length`, Target: `duration_minutes` | Seluruh fitur notebook + `service_tier`, `service_location`, `parts_replaced_count`, `dust_severity`, `technician_experience_years`, Target: `actual_duration_minutes` | **100% Cocok Sempurna** (Mendukung pipeline notebook dan fitur domain) |
| `04_service_demand_forecasting.ipynb` | `service_demand_synthetic.csv` | `date`, `service_count`, `day_of_week`, `is_weekend`, `is_holiday`, `lag_1_day`, `lag_7_days`, `rolling_mean_7d` | Seluruh fitur notebook + `service_category`, `academic_phase`, `promo_active`, Target: `demand_count` | **100% Cocok Sempurna** (Mendukung time-series multi-kategori dan peramalan univariat) |
| `05_sparepart_demand_forecasting.ipynb` | `sparepart_demand_synthetic.csv` | `part_sku`, `part_category`, `weekly_consumption`, `current_stock_level`, `lead_time_days`, `historical_consumption_4w` | Seluruh fitur notebook + `date`, `sparepart_category`, `units_demanded`, `stock_available`, `unit_cost_idr`, `is_weekend` | **100% Cocok Sempurna** (Mendukung pemodelan konsumsi mingguan dan transaksi harian) |

---

## 4. Protokol Validasi Data & Penjaminan Kualitas

Seluruh dataset telah melalui pengujian otomatis dengan aturan verifikasi berikut:
1. **Integritas Skema**: Header kolom, format nama, dan tipe data sesuai spesifikasi kontrak.
2. **Ketiadaan Missing Values**: Nol data kosong (`null`, `NaN`, atau string kosong di seluruh baris).
3. **Deduplikasi Kalimat**: Nol duplikasi teks pada `intent_synthetic.csv` (600 teks unik terverifikasi).
4. **Distribusi Kelas Seimbang**: Masing-masing dari 6 kelas intent memiliki tepat 100 sampel.
5. **Kewajaran Target**:
   - `actual_duration_minutes`: Minimum 20.0 menit, Maksimum 170.9 menit, Rata-rata 88.0 menit.
   - `demand_count`: Minimum 0, Maksimum 23, Rata-rata 3.47 unit/hari/kategori.
   - `units_demanded`: Minimum 0, Maksimum 23, Rata-rata 2.69 unit/hari/kategori.
6. **Konsistensi Kronologis**: Tanggal tersusun berurutan secara monoton naik (*strictly non-decreasing*) tanpa ada tanggal yang terlewat dari 1 Januari 2024 hingga 31 Maret 2026 (821 hari kalender berurutan).

---

## 5. Keterbatasan & Batasan Penggunaan (Known Limitations)

1. **Bukan Data Realita Operasional**: Pola permintaan, rata-rata durasi servis, dan fluktuasi harian adalah hasil sintesis matematis berdasarkan asumsi domain wajar. Model yang dilatih pada dataset ini tidak boleh diklaim memiliki akurasi operasional dunia nyata tanpa pengujian lapangan.
2. **Karakteristik Teks Terbatas**: Korpus intent berfokus pada variasi bahasa Indonesia percakapan yang umum digunakan pada customer support perbaikan laptop di area Jabodetabek. Dialek daerah khusus di luar Jawa Barat/DKI Jakarta belum sepenuhnya terwakili.
3. **Pemisahan dari Owner CSV**: Dataset ini dirancang untuk melengkapi kebutuhan eksperimen notebook dan tidak menggantikan file spreadsheet asli operasional Codeva (`JADWAL SERVICE SEPTEMBER 2025.csv` atau data bulanan di `data-spreadsheets/`).
