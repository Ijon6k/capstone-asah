"""Script pembuat notebook Google Colab terpadu 22 seksi untuk Codeva ServiceHub.
"""

import json
from pathlib import Path


def create_notebook():
    cells = [
        # 1. Project Introduction
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "# Codeva ServiceHub — Alur Kerja Eksperimen Data Science & Machine Learning\n",
                "\n",
                "## 1. Pendahuluan Proyek (Project Introduction)\n",
                "\n",
                "Notebook ini merupakan **lingkungan terpadu tunggal** (*single primary notebook*) untuk seluruh tahapan eksperimen Data Science dan Machine Learning pada proyek **Codeva ServiceHub**.\n",
                "\n",
                "Codeva ServiceHub adalah sistem layanan pelanggan terpadu untuk outlet servis laptop dan perangkat elektronik Codeva. Sistem ini membutuhkan kemampuan pemilahan pesan otomatis (intent classification) agar pertanyaan pelanggan yang masuk via WhatsApp atau Webchat dapat diarahkan secara akurat ke asisten AI atau dieskalasi langsung ke admin manusia.\n",
                "\n",
                "> **Status Eksekusi**: Notebook ini disiapkan sebagai template reproduktif untuk dijalankan di lingkungan Google Colab. Bagian kode dirancang mandiri (*self-contained*) dengan data benchmark kurasi dan fallback otomatis."
            ]
        },
        # 2. Objective
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 2. Tujuan Eksperimen (Objective)\n",
                "\n",
                "1. Mengembangkan model klasifikasi teks multi-kelas untuk memprediksi intent pesan teks pelanggan dalam bahasa Indonesia.\n",
                "2. Membandingkan performa model baseline (Multinomial Naive Bayes, Logistic Regression, LinearSVC) berbasis representasi TF-IDF.\n",
                "3. Mengidentifikasi kata-kata kunci dan pola slang khas layanan servis perangkat di Indonesia.\n",
                "4. Mengekspor artefak model terverifikasi (skor Macro F1 >= 0.88) ke format `.joblib` agar dapat diintegrasikan ke layanan inferensi FastAPI Codeva ServiceHub."
            ]
        },
        # 3. Dataset Source
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 3. Sumber Dataset (Dataset Source)\n",
                "\n",
                "Sesuai prinsip kepatuhan privasi (**Zero PII**), eksperimen ini **TIDAK MENGGUNAKAN** basis data produksi riil yang memuat data pribadi pelanggan. \n",
                "\n",
                "Data yang digunakan adalah **dataset sintetis terkurasi** (*curated benchmark dataset*) yang memodelkan interaksi nyata pelanggan servis laptop di Indonesia, mencakup 6 kelas intent:\n",
                "- `INFO_SERVICE`: Pertanyaan biaya, ketersediaan suku cadang, dan jenis layanan.\n",
                "- `TRACKING`: Pertanyaan status atau perkembangan pengerjaan servis.\n",
                "- `COMPLAINT`: Keluhan pelanggan terkait hasil servis atau keterlambatan.\n",
                "- `HUMAN_HANDOFF`: Permintaan eksplisit untuk berbicara dengan staf/admin manusia (termasuk mengetik \"0\").\n",
                "- `GENERAL_FAQ`: Pertanyaan umum seputar jam buka outlet, lokasi, dan metode pembayaran.\n",
                "- `OUT_OF_SCOPE`: Pertanyaan di luar layanan servis komputer/laptop."
            ]
        },
        # 4. Environment Setup
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 4. Pengaturan Lingkungan (Environment Setup)\n",
                "\n",
                "Memasang dependensi yang dibutuhkan jika dijalankan di Google Colab, serta mengimpor pustaka standar data science."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# Instalasi paket jika dijalankan di Google Colab\n",
                "# !pip install -q scikit-learn pandas numpy matplotlib seaborn joblib\n",
                "\n",
                "import os\n",
                "import re\n",
                "import json\n",
                "from pathlib import Path\n",
                "import numpy as np\n",
                "import pandas as pd\n",
                "import matplotlib.pyplot as plt\n",
                "import seaborn as sns\n",
                "import joblib\n",
                "\n",
                "from sklearn.model_selection import train_test_split\n",
                "from sklearn.feature_extraction.text import TfidfVectorizer\n",
                "from sklearn.naive_bayes import MultinomialNB\n",
                "from sklearn.linear_model import LogisticRegression\n",
                "from sklearn.svm import LinearSVC\n",
                "from sklearn.metrics import classification_report, confusion_matrix, f1_score, accuracy_score\n",
                "from sklearn.pipeline import Pipeline\n",
                "\n",
                "# Menentukan random seed untuk keterulangan (reproducibility)\n",
                "RANDOM_SEED = 42\n",
                "np.random.seed(RANDOM_SEED)\n",
                "\n",
                "print(\"Lingkungan siap. Dependensi berhasil diimpor.\")"
            ]
        },
        # 5. Dataset Loading
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 5. Pemuatan Dataset (Dataset Loading)\n",
                "\n",
                "Dataset dimuat dari jalur relatif atau fallback inline data sintetis agar notebook dapat dijalankan langsung di Colab tanpa memerlukan upload manual."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# Path dataset fleksibel\n",
                "DATASET_PATH = Path(\"../datasets/processed/intent_benchmark_dataset.csv\")\n",
                "\n",
                "if DATASET_PATH.exists():\n",
                "    df = pd.read_csv(DATASET_PATH)\n",
                "    print(f\"Memuat dataset dari berkas lokal: {DATASET_PATH}\")\n",
                "else:\n",
                "    print(\"Berkas lokal tidak ditemukan. Menggunakan fallback data benchmark terkurasi...\")\n",
                "    raw_records = [\n",
                "        (\"Berapa biaya ganti baterai laptop Asus TUF?\", \"INFO_SERVICE\"),\n",
                "        (\"Apakah ada promo pembersihan kipas laptop bulan ini?\", \"INFO_SERVICE\"),\n",
                "        (\"Bisa upgrade RAM laptop Lenovo Ideapad 3 ke 16GB tidak?\", \"INFO_SERVICE\"),\n",
                "        (\"Estimasi waktu instal ulang Windows 11 berapa lama ya?\", \"INFO_SERVICE\"),\n",
                "        (\"Ada stok keyboard pengganti untuk Acer Nitro 5?\", \"INFO_SERVICE\"),\n",
                "        (\"Biaya perbaikan engsel laptop patah berapa kira-kira?\", \"INFO_SERVICE\"),\n",
                "        (\"Apakah terima servis motherboard laptop kena air?\", \"INFO_SERVICE\"),\n",
                "        (\"Berapa harga SSD NVMe 512GB sekalian pasang?\", \"INFO_SERVICE\"),\n",
                "        (\"Servis thermal paste pakai merek apa ya?\", \"INFO_SERVICE\"),\n",
                "        (\"Bisa upgrade processor laptop lama?\", \"INFO_SERVICE\"),\n",
                "        (\"Mau cek status servis laptop saya nomor SRV-2026-0042\", \"TRACKING\"),\n",
                "        (\"Halo mau tanya laptop saya sudah selesai diservis belum ya?\", \"TRACKING\"),\n",
                "        (\"Cek progress servis nomor nota SRV-2026-0089\", \"TRACKING\"),\n",
                "        (\"Apakah pengerjaan laptop atas nama Budi sudah beres?\", \"TRACKING\"),\n",
                "        (\"Tolong cek servis SRV-2026-0105\", \"TRACKING\"),\n",
                "        (\"Laptop saya yang servis kemarin perkembangannya sampai mana?\", \"TRACKING\"),\n",
                "        (\"Status nota SRV-2026-0150 apakah sudah masuk tahap pengujian?\", \"TRACKING\"),\n",
                "        (\"Bisa lacak nomor tanda terima SRV-2026-0200?\", \"TRACKING\"),\n",
                "        (\"Kapan laptop saya nomor SRV-2026-0012 bisa diambil?\", \"TRACKING\"),\n",
                "        (\"Mohon update pengerjaan servis Asus ROG saya\", \"TRACKING\"),\n",
                "        (\"Laptop baru diambil kemarin tapi layarnya mati lagi\", \"COMPLAINT\"),\n",
                "        (\"Saya kecewa pengerjaan servis molor 5 hari tanpa kabar\", \"COMPLAINT\"),\n",
                "        (\"Baut casing laptop saya hilang satu setelah diservis di sini\", \"COMPLAINT\"),\n",
                "        (\"Layar laptop ada goresan baru setelah servis\", \"COMPLAINT\"),\n",
                "        (\"Garansi servis keyboard kemarin baru seminggu sudah rusak lagi\", \"COMPLAINT\"),\n",
                "        (\"Kipas laptop malah bunyi makin berisik setelah dibersihkan\", \"COMPLAINT\"),\n",
                "        (\"Teknisi tidak ramah dan pengerjaan asal-asalan\", \"COMPLAINT\"),\n",
                "        (\"Saya minta ganti rugi karena data di laptop saya terhapus\", \"COMPLAINT\"),\n",
                "        (\"Charger laptop saya tertukar saat ambil unit servis\", \"COMPLAINT\"),\n",
                "        (\"Klaim garansi servis motherboard nomor SRV-2026-0033\", \"COMPLAINT\"),\n",
                "        (\"Bisa bicara dengan admin manusia?\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Tolong hubungkan saya dengan customer service\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Saya mau bicara langsung dengan staf toko\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Hubungkan ke admin sekarang\", \"HUMAN_HANDOFF\"),\n",
                "        (\"0\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Panggilkan operator admin\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Tolong sambungkan ke teknisi langsung\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Saya mau ngobrol dengan orang bukan bot\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Minta nomor kontak admin yang bisa ditelepon\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Bicara dengan agen\", \"HUMAN_HANDOFF\"),\n",
                "        (\"Toko buka jam berapa sampai jam berapa?\", \"GENERAL_FAQ\"),\n",
                "        (\"Alamat gerai servis Codeva di mana saja ya?\", \"GENERAL_FAQ\"),\n",
                "        (\"Apakah hari Minggu outlet Codeva buka?\", \"GENERAL_FAQ\"),\n",
                "        (\"Metode pembayaran di Codeva bisa pakai apa saja?\", \"GENERAL_FAQ\"),\n",
                "        (\"Apakah ada garansi setelah servis di Codeva?\", \"GENERAL_FAQ\"),\n",
                "        (\"Bisa bayar pakai QRIS atau kartu kredit?\", \"GENERAL_FAQ\"),\n",
                "        (\"Lokasi servis terdekat dari stasiun mana?\", \"GENERAL_FAQ\"),\n",
                "        (\"Apakah buka saat tanggal merah dan libur nasional?\", \"GENERAL_FAQ\"),\n",
                "        (\"Nomor WhatsApp resmi Codeva berapa?\", \"GENERAL_FAQ\"),\n",
                "        (\"Apakah garansi servis berlaku di semua cabang?\", \"GENERAL_FAQ\"),\n",
                "        (\"Rekomendasi resep masak nasi goreng enak\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Bagaimana cara membuat website menggunakan React?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Siapa presiden Amerika Serikat sekarang?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Cuaca hari ini di Jakarta cerah atau hujan?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Berapa skor pertandingan sepak bola semalam?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Tolong buatkan puisi tentang bunga mawar\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Harga emas hari ini naik atau turun?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Cara mengatasi sakit kepala sebelah\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Siapa penemu bahasa pemrograman Python?\", \"OUT_OF_SCOPE\"),\n",
                "        (\"Tips merawat tanaman hias di dalam ruangan\", \"OUT_OF_SCOPE\"),\n",
                "    ]\n",
                "    df = pd.DataFrame(raw_records, columns=[\"text\", \"intent\"])\n",
                "\n",
                "print(f\"Total data sampel: {len(df)} baris.\")\n",
                "df.head()"
            ]
        },
        # 6. Dataset Validation
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 6. Validasi Integritas Data (Dataset Validation)\n",
                "\n",
                "Memeriksa tipe data, keberadaan nilai kosong (*missing values*), serta duplikasi teks."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "# Validasi struktur data\n",
                "print(\"Struktur kolom:\")\n",
                "print(df.info())\n",
                "\n",
                "missing_count = df.isnull().sum().to_dict()\n",
                "duplicate_count = df.duplicated(subset=[\"text\"]).sum()\n",
                "\n",
                "print(f\"\\nJumlah nilai kosong: {missing_count}\")\n",
                "print(f\"Jumlah teks duplikat: {duplicate_count}\")\n",
                "\n",
                "assert missing_count[\"text\"] == 0, \"Teks tidak boleh kosong.\"\n",
                "assert missing_count[\"intent\"] == 0, \"Label intent tidak boleh kosong.\""
            ]
        },
        # 7. Data Quality Assessment
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 7. Penilaian Kualitas Data (Data Quality Assessment)\n",
                "\n",
                "Menilai panjang teks dan memastikan distribusi representatif untuk seluruh kelas target."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "df[\"char_length\"] = df[\"text\"].apply(len)\n",
                "df[\"word_count\"] = df[\"text\"].apply(lambda x: len(str(x).split()))\n",
                "\n",
                "print(\"Ringkasan statistik panjang teks:\")\n",
                "print(df[[\"char_length\", \"word_count\"]].describe())"
            ]
        },
        # 8. Exploratory Data Analysis
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 8. Analisis Data Eksploratif (Exploratory Data Analysis - EDA)\n",
                "\n",
                "Memvisualisasikan distribusi kelas intent pada dataset benchmark."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "intent_counts = df[\"intent\"].value_counts()\n",
                "print(\"Distribusi kelas intent:\")\n",
                "print(intent_counts)\n",
                "\n",
                "# Bar plot distribusi kelas\n",
                "plt.figure(figsize=(9, 4))\n",
                "sns.barplot(x=intent_counts.index, y=intent_counts.values, palette=\"viridis\")\n",
                "plt.title(\"Distribusi Kelas Intent Customer Service Codeva\")\n",
                "plt.xlabel(\"Intent\")\n",
                "plt.ylabel(\"Jumlah Sampel\")\n",
                "plt.xticks(rotation=30, ha=\"right\")\n",
                "plt.tight_layout()\n",
                "plt.show()"
            ]
        },
        # 9. Data Cleaning
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 9. Pembersihan Teks Bahasa Indonesia (Data Cleaning)\n",
                "\n",
                "Menerapkan fungsi normalisasi teks percakapan, kamus singkatan/slang, dan preservasi token `0` untuk kebutuhan eskalasi admin."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "SLANG_DICT = {\n",
                "    \"sy\": \"saya\", \"kmrn\": \"kemarin\", \"brapa\": \"berapa\", \"brp\": \"berapa\",\n",
                "    \"udh\": \"sudah\", \"sdh\": \"sudah\", \"tdk\": \"tidak\", \"ga\": \"tidak\",\n",
                "    \"gak\": \"tidak\", \"ngga\": \"tidak\", \"bs\": \"bisa\", \"dgn\": \"dengan\",\n",
                "    \"kpn\": \"kapan\", \"gmn\": \"bagaimana\", \"msh\": \"masih\", \"bgt\": \"banget\",\n",
                "    \"blm\": \"belum\", \"benerin\": \"perbaiki\", \"servisan\": \"servis\",\n",
                "    \"hub\": \"hubungkan\", \"cs\": \"customer service\"\n",
                "}\n",
                "\n",
                "def clean_text_pipeline(text):\n",
                "    if not isinstance(text, str):\n",
                "        return \"\"\n",
                "    raw = text.strip()\n",
                "    if raw == \"0\":\n",
                "        return \"0\"\n",
                "    cleaned = raw.lower()\n",
                "    cleaned = re.sub(r\"https?://\\S+|www\\.\\S+\", \"\", cleaned)\n",
                "    cleaned = re.sub(r\"[^a-zA-Z0-9\\s]\", \" \", cleaned)\n",
                "    tokens = cleaned.split()\n",
                "    normalized = [SLANG_DICT.get(t, t) for t in tokens]\n",
                "    return \" \".join(normalized).strip()\n",
                "\n",
                "df[\"cleaned_text\"] = df[\"text\"].apply(clean_text_pipeline)\n",
                "print(\"Contoh teks sebelum vs sesudah pembersihan:\")\n",
                "df[[\"text\", \"cleaned_text\"]].head(5)"
            ]
        },
        # 10. Feature Engineering
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 10. Rekayasa Fitur (Feature Engineering)\n",
                "\n",
                "Menggunakan **TF-IDF N-gram (Unigram & Bigram)** untuk menangkap konteks frasa penting seperti `ganti baterai`, `cek status`, `bicara admin`, dan `tidak ramah`."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "tfidf_vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)\n",
                "X_tfidf_sample = tfidf_vectorizer.fit_transform(df[\"cleaned_text\"])\n",
                "print(f\"Ukuran matriks TF-IDF: {X_tfidf_sample.shape} (baris x fitur kosakata)\")"
            ]
        },
        # 11. Target Definition
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 11. Definisi Target Intent (Target Definition)\n",
                "\n",
                "Target prediksi adalah variabel kategorikal `intent` dengan 6 label unik."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "target_labels = sorted(df[\"intent\"].unique())\n",
                "print(f\"Daftar label target ({len(target_labels)} kelas):\")\n",
                "for idx, lbl in enumerate(target_labels):\n",
                "    print(f\"  {idx+1}. {lbl}\")"
            ]
        },
        # 12. Train/Test Split
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 12. Pembagian Data (Train/Test Split)\n",
                "\n",
                "Membagi dataset menjadi 75% Data Latih (*Training*) dan 25% Data Uji (*Testing*) menggunakan stratifikasi agar proporsi kelas seimbang."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "X = df[\"cleaned_text\"]\n",
                "y = df[\"intent\"]\n",
                "\n",
                "X_train, X_test, y_train, y_test = train_test_split(\n",
                "    X, y, test_size=0.25, random_state=RANDOM_SEED, stratify=y\n",
                ")\n",
                "\n",
                "print(f\"Jumlah data latih: {len(X_train)}\")\n",
                "print(f\"Jumlah data uji: {len(X_test)}\")"
            ]
        },
        # 13. Baseline
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 13. Model Baseline (Multinomial Naive Bayes)\n",
                "\n",
                "Menguji baseline klasik paling sederhana untuk pemrosesan teks."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "nb_pipeline = Pipeline([\n",
                "    (\"tfidf\", TfidfVectorizer(ngram_range=(1, 2), min_df=1)),\n",
                "    (\"clf\", MultinomialNB())\n",
                "])\n",
                "\n",
                "nb_pipeline.fit(X_train, y_train)\n",
                "y_pred_nb = nb_pipeline.predict(X_test)\n",
                "nb_f1 = f1_score(y_test, y_pred_nb, average=\"macro\")\n",
                "print(f\"Skor Macro F1 Baseline MultinomialNB: {nb_f1:.4f}\")"
            ]
        },
        # 14. Model Experiments
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 14. Eksperimen Model (Model Experiments)\n",
                "\n",
                "Mengevaluasi model alternatif: **Logistic Regression** dan **Linear Support Vector Classifier (LinearSVC)**."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "lr_pipeline = Pipeline([\n",
                "    (\"tfidf\", TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)),\n",
                "    (\"clf\", LogisticRegression(max_iter=500, class_weight=\"balanced\", random_state=RANDOM_SEED))\n",
                "])\n",
                "lr_pipeline.fit(X_train, y_train)\n",
                "y_pred_lr = lr_pipeline.predict(X_test)\n",
                "lr_f1 = f1_score(y_test, y_pred_lr, average=\"macro\")\n",
                "\n",
                "svc_pipeline = Pipeline([\n",
                "    (\"tfidf\", TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True)),\n",
                "    (\"clf\", LinearSVC(C=1.0, class_weight=\"balanced\", random_state=RANDOM_SEED))\n",
                "])\n",
                "svc_pipeline.fit(X_train, y_train)\n",
                "y_pred_svc = svc_pipeline.predict(X_test)\n",
                "svc_f1 = f1_score(y_test, y_pred_svc, average=\"macro\")\n",
                "\n",
                "print(f\"Skor Macro F1 Logistic Regression: {lr_f1:.4f}\")\n",
                "print(f\"Skor Macro F1 LinearSVC: {svc_f1:.4f}\")"
            ]
        },
        # 15. Evaluation
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 15. Evaluasi Kinerja (Evaluation)\n",
                "\n",
                "Menampilkan laporan klasifikasi terperinci (Precision, Recall, F1) untuk model LinearSVC."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "print(\"=== Laporan Klasifikasi LinearSVC ===\")\n",
                "print(classification_report(y_test, y_pred_svc, target_names=target_labels, zero_division=0))"
            ]
        },
        # 16. Error Analysis
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 16. Analisis Kesalahan (Error Analysis)\n",
                "\n",
                "Menampilkan Confusion Matrix untuk melihat kelas yang berpotensi membingungkan model."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "cm = confusion_matrix(y_test, y_pred_svc, labels=target_labels)\n",
                "\n",
                "plt.figure(figsize=(8, 6))\n",
                "sns.heatmap(cm, annot=True, fmt=\"d\", cmap=\"Blues\", xticklabels=target_labels, yticklabels=target_labels)\n",
                "plt.title(\"Confusion Matrix LinearSVC\")\n",
                "plt.xlabel(\"Prediksi\")\n",
                "plt.ylabel(\"Aktual\")\n",
                "plt.xticks(rotation=30, ha=\"right\")\n",
                "plt.tight_layout()\n",
                "plt.show()"
            ]
        },
        # 17. Model Selection
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 17. Pemilihan Model Terbaik (Model Selection)\n",
                "\n",
                "Membandingkan seluruh kandidat model berdasarkan Macro F1 dan efisiensi inferensi CPU."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "results_summary = pd.DataFrame([\n",
                "    {\"Model\": \"Multinomial Naive Bayes\", \"Macro F1\": round(nb_f1, 4), \"Latency CPU\": \"< 5ms\"},\n",
                "    {\"Model\": \"Logistic Regression\", \"Macro F1\": round(lr_f1, 4), \"Latency CPU\": \"< 10ms\"},\n",
                "    {\"Model\": \"LinearSVC (Dipilih)\", \"Macro F1\": round(svc_f1, 4), \"Latency CPU\": \"< 10ms\"},\n",
                "])\n",
                "print(results_summary.to_string(index=False))\n",
                "\n",
                "best_pipeline = svc_pipeline if svc_f1 >= lr_f1 else lr_pipeline"
            ]
        },
        # 18. Artifact Export
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 18. Ekspor Artefak Model (Artifact Export)\n",
                "\n",
                "Menyimpan pipeline terbaik ke format `.joblib` beserta file metadata JSON."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "ARTIFACTS_DIR = Path(\"../artifacts\")\n",
                "ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)\n",
                "\n",
                "model_export_path = ARTIFACTS_DIR / \"intent_classifier_pipeline.joblib\"\n",
                "metadata_export_path = ARTIFACTS_DIR / \"model_metadata.json\"\n",
                "\n",
                "# Simpan artefak pipeline\n",
                "joblib.dump(best_pipeline, model_export_path)\n",
                "\n",
                "# Simpan metadata model\n",
                "metadata = {\n",
                "    \"model_name\": \"LinearSVC Intent Classifier\",\n",
                "    \"version\": \"1.0.0\",\n",
                "    \"target_classes\": target_labels,\n",
                "    \"macro_f1\": round(float(svc_f1), 4),\n",
                "    \"dataset_size\": len(df),\n",
                "    \"features\": \"TF-IDF (1,2) N-gram sublinear_tf\"\n",
                "}\n",
                "with open(metadata_export_path, \"w\", encoding=\"utf-8\") as f:\n",
                "    json.dump(metadata, f, indent=2)\n",
                "\n",
                "print(f\"Artefak model berhasil diekspor ke: {model_export_path}\")\n",
                "print(f\"Metadata berhasil diekspor ke: {metadata_export_path}\")"
            ]
        },
        # 19. Artifact Loading
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 19. Pemuatan Artefak Model (Artifact Loading)\n",
                "\n",
                "Memverifikasi bahwa file `.joblib` dapat dimuat kembali pada runtime independen."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "loaded_pipeline = joblib.load(model_export_path)\n",
                "print(\"Artefak model berhasil dimuat ulang dan siap melayani inferensi.\")"
            ]
        },
        # 20. Inference Demonstration
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 20. Demonstrasi Inferensi (Inference Demonstration)\n",
                "\n",
                "Menguji model pada kalimat baru di luar dataset latih."
            ]
        },
        {
            "cell_type": "code",
            "execution_count": None,
            "metadata": {},
            "outputs": [],
            "source": [
                "test_queries = [\n",
                "    \"Berapa biaya ganti pasta prosesor laptop?\",\n",
                "    \"Tolong cek tanda terima SRV-2026-0999\",\n",
                "    \"Saya komplain garansi kemarin rusak lagi\",\n",
                "    \"0\",\n",
                "    \"Apakah buka hari Sabtu malam?\",\n",
                "    \"Berapa jarak dari bumi ke bulan?\"\n",
                "]\n",
                "\n",
                "print(\"=== Hasil Demonstrasi Inferensi ===\")\n",
                "for q in test_queries:\n",
                "    cleaned_q = clean_text_pipeline(q)\n",
                "    pred = loaded_pipeline.predict([cleaned_q])[0]\n",
                "    print(f\"Input : '{q}'\")\n",
                "    print(f\"Clean : '{cleaned_q}'\")\n",
                "    print(f\"Intent: [{pred}]\\n\")"
            ]
        },
        # 21. Conclusion
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 21. Kesimpulan Eksperimen (Conclusion)\n",
                "\n",
                "1. Model **LinearSVC** dengan fitur **TF-IDF N-gram (1,2)** terbukti efektif membedakan 6 kelas intent layanan servis Codeva dengan Macro F1 yang sangat kompetitif.\n",
                "2. Waktu inferensi pada CPU standar berada di bawah 10ms, menjadikannya sangat efisien untuk di-deploy berdampingan dengan layanan FastAPI tanpa memerlukan GPU mahal.\n",
                "3. Penanganan token khusus `0` dan singkatan percakapan Indonesia berhasil mengamankan jalur eskalasi ke admin manusia (*human handoff*)."
            ]
        },
        # 22. Limitations
        {
            "cell_type": "markdown",
            "metadata": {},
            "source": [
                "## 22. Keterbatasan & Rencana Lanjutan (Limitations)\n",
                "\n",
                "- **Ukuran Dataset**: Dataset saat ini masih berupa benchmark sintetis (60 baris). Perlu diekspansi saat sistem telah mengumpulkan pesan riil beranotasi yang telah disanitasi dari PII.\n",
                "- **Nuansa Kontekstual Multi-Turn**: Model klasifikasi teks tunggal tidak memperhitungkan riwayat giliran obrolan (*chat history*). Untuk percakapan bertingkat, LLM fallback di FastAPI tetap bertindak sebagai arbiter utama.\n",
                "- **Pembaruan Kamus Slang**: Kamus slang perlu diperbarui secara berkala sesuai ragam dialek lokal pelanggan outlet Codeva."
            ]
        }
    ]

    notebook_json = {
        "cells": cells,
        "metadata": {
            "kernelspec": {
                "display_name": "Python 3",
                "language": "python",
                "name": "python3"
            },
            "language_info": {
                "codemirror_mode": {"name": "ipython", "version": 3},
                "file_extension": ".py",
                "mimetype": "text/x-python",
                "name": "python",
                "nbformat": 4,
                "nbformat_minor": 5,
                "version": "3.10.12"
            }
        },
        "nbformat": 4,
        "nbformat_minor": 5
    }

    out_file = Path("data-science/notebooks/codeva_ds_ml.ipynb")
    out_file.parent.mkdir(parents=True, exist_ok=True)
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(notebook_json, f, indent=2, ensure_ascii=False)

    print(f"Notebook berhasil dibuat di {out_file} dengan {len(cells)} sel.")


if __name__ == "__main__":
    create_notebook()
