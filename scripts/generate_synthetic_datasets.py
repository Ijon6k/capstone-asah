"""Generator for Codeva ServiceHub Reproducible Synthetic Datasets Suite.

Produces 4 synthetic datasets for approved Data Science notebooks:
1. intent_synthetic.csv
2. service_duration_synthetic.csv
3. service_demand_synthetic.csv
4. sparepart_demand_synthetic.csv

Zero-PII compliant. Informed by owner operational CSV without copying private data.
Deterministic with fixed seed (SEED = 42).
"""

import csv
import random
import datetime
import math
from pathlib import Path

SEED = 42
random.seed(SEED)

BASE_DIR = Path(__file__).resolve().parent.parent
SYNTHETIC_DIR = BASE_DIR / "data-science" / "datasets" / "synthetic"
SYNTHETIC_DIR.mkdir(parents=True, exist_ok=True)

# ==============================================================================
# 1. INTENT CLASSIFICATION SYNTHETIC DATASET (intent_synthetic.csv)
# 600 unique customer utterances (100 per class)
# Classes: INFO_SERVICE, TRACKING, COMPLAINT, HUMAN_HANDOFF, GENERAL_FAQ, OUT_OF_SCOPE
# ==============================================================================

intents_data = {
    "INFO_SERVICE": [
        "Berapa biaya ganti baterai laptop Asus TUF?",
        "Apakah ada promo pembersihan kipas laptop bulan ini?",
        "Bisa upgrade RAM laptop Lenovo Ideapad 3 ke 16GB tidak?",
        "Estimasi waktu instal ulang Windows 11 berapa lama ya?",
        "Ada stok keyboard pengganti untuk Acer Nitro 5?",
        "Biaya perbaikan engsel laptop patah berapa kira-kira?",
        "Apakah terima servis motherboard laptop kena air?",
        "Berapa harga SSD NVMe 512GB sekalian pasang?",
        "Servis thermal paste pakai merek apa ya?",
        "Bisa upgrade processor laptop lama?",
        "Berapa ongkos pasang liquid metal untuk Asus ROG Zephyrus?",
        "Pengerjaan deep cleaning laptop berapa hari ya kak?",
        "Bisa tambah slot SSD kedua untuk laptop MSI Bravo 15?",
        "Ada stok baterai original Dell Latitude 5401?",
        "Berapa estimasi biaya ganti port charger Type C laptop HP?",
        "Apakah menerima upgrade wifi card ke Wifi 6E?",
        "Berapa harga thermal pad Honeywell PTM7950 di Codeva?",
        "Laptop saya cepat panas saat main game, solusinya repasta atau apa?",
        "Bisa bersihkan debu kipas laptop tanpa ganti pasta?",
        "Berapa biaya perbaikan speaker laptop yang suaranya pecah?",
        "Apakah ada jasa backup data hardisk sebelum instal ulang?",
        "Bisa pasang thermal paste Arctic MX-4 untuk laptop kantor?",
        "Berapa harga ganti layar LCD 144Hz untuk laptop gaming Lenovo Legion?",
        "Terima perbaikan trackpad laptop yang macet atau tidak responsif?",
        "Berapa biaya flash BIOS laptop yang gagal booting?",
        "Apakah ada paket cleaning repasta Starter dan Performance?",
        "Berapa selisih harga pasta Maxtor CTG8 dengan Grizzly Kryonaut?",
        "Bisa servis keyboard laptop yang beberapa tombolnya mati?",
        "Berapa biaya instal ulang driver VGA Nvidia RTX 3050?",
        "Apakah ada jasa penggantian pasta pendingin untuk MacBook Pro?",
        "Berapa biaya kalibrasi baterai laptop yang drop?",
        "Ada paket repasta hemat untuk mahasiswa?",
        "Berapa lama waktu yang dibutuhkan untuk ganti keyboard laptop Asus?",
        "Apakah menjual pasta thermal suntikan eceran?",
        "Bisa rakit PC gaming di workshop Codeva?",
        "Berapa biaya pembersihan jamur atau korosi pada motherboard?",
        "Ada thermal putty k5 pro untuk vram laptop?",
        "Berapa estimasi biaya ganti thermal pad laptop Acer Predator?",
        "Apakah menerima perbaikan casing laptop yang renggang?",
        "Bisa upgrade storage SSD 1TB untuk laptop Dell Vostro?",
        "Berapa biaya pengecekan awal atau diagnosa kerusakan laptop?",
        "Bisa ganti pasta termal Thermalright TFX di sini?",
        "Apakah ada garansi setelah ganti layar LCD di Codeva?",
        "Berapa harga fan replacement untuk laptop Asus ROG Strix?",
        "Bisa bantu atasi laptop blue screen Windows stop code?",
        "Berapa biaya ganti web camera laptop yang buram atau rusak?",
        "Apakah menerima servis laptop jadul keluaran 2012?",
        "Bisa konsultasi pemilihan spesifikasi SSD untuk laptop saya?",
        "Berapa biaya repaste laptop Axioo Pongo?",
        "Ada jasa pasang dual boot Windows dan Ubuntu?",
        "Berapa biaya servis engsel kanan laptop Acer Aspire?",
        "Apakah bisa request merk thermal paste Noctua NT-H2?",
        "Berapa harga baterai laptop HP Pavilion Gaming 15?",
        "Bisa bersihkan debu heatsink yang tersumbat di laptop MSI?",
        "Berapa biaya reballing chip VGA laptop?",
        "Apakah menerima ganti jack audio 3.5mm laptop yang patah?",
        "Berapa ongkos pasang RAM yang dibeli sendiri dari luar?",
        "Bisa repaste laptop on-site ke kampus Gunadarma?",
        "Berapa biaya service laptop mati total tidak ada lampu indikator?",
        "Ada paket deep cleaning plus instal ulang Windows?",
        "Berapa estimasi ganti kabel fleksibel layar laptop Asus?",
        "Bisa bersihkan keyboard mekanikal eksternal juga tidak?",
        "Berapa harga pasta pendingin Grizzly Duronaut di Codeva?",
        "Apakah menerima servis monitor komputer PC?",
        "Berapa biaya upgrade RAM 32GB DDR5 untuk laptop gaming?",
        "Bisa cek kesehatan hardisk dan SSD saya yang lambat?",
        "Berapa biaya perbaikan tombol power laptop yang mendem?",
        "Ada stok adaptor charger original Lenovo 65 Watt?",
        "Berapa biaya repasta Helios V2 untuk laptop Asus TUF?",
        "Bisa atasi laptop yang sering freeze saat render video?",
        "Berapa ongkos home service servis laptop ke area Cimanggis?",
        "Apakah ada diskon servis untuk member Codeva Universal Pass?",
        "Berapa biaya ganti pasta pendingin Thermalright TF-8?",
        "Bisa pasang thermal pad tebal 1.0mm pada vram laptop HP Victus?",
        "Berapa lama pengerjaan ganti pasta pendingin laptop standar?",
        "Ada jasa migrasi data dari HDD lama ke SSD baru?",
        "Berapa biaya servis laptop yang kena tumpahan kopi?",
        "Bisa bantu reset password BIOS laptop Lenovo ThinkPad?",
        "Berapa harga engsel laptop original Dell Inspiron?",
        "Apakah ada garansi untuk jasa instal ulang sistem operasi?",
        "Berapa estimasi harga keyboard RGB laptop Asus TUF Gaming?",
        "Bisa upgrade thermal system dengan cooper shim?",
        "Berapa biaya ganti pasta Arctic MX-6 paket Performance?",
        "Ada jasa optimasi airflow casing laptop gaming?",
        "Berapa biaya servis socket RAM laptop yang kendor?",
        "Bisa bersihkan kipas blower laptop tanpa bongkar total?",
        "Berapa harga pasta pendingin Honeywell 7950 paket Starter?",
        "Apakah menerima servis laptop Lenovo Yoga layar sentuh?",
        "Berapa biaya instalasi antivirus dan software office original?",
        "Bisa ganti pasta laptop HP Envy yang bodinya tipis?",
        "Berapa estimasi biaya ganti touchpad laptop Acer Swift?",
        "Ada stok kipas pendingin laptop MSI Modern 14?",
        "Berapa biaya servis speaker laptop yang suaranya kresek-kresek?",
        "Bisa pasang heatsink tambahan untuk NVMe M.2 laptop?",
        "Berapa tarif repasta laptop kantor Dell Optiplex micro?",
        "Apakah melayani pembersihan cairan bekas tumpahan susu di motherboard?",
        "Berapa biaya repaste laptop Asus ZenBook duo screen?",
        "Ada jasa repasta untuk mini PC atau Mac Mini?",
        "Berapa lama garansi pemasangan suku cadang keyboard baru?",
        "Bisa konsultasi spek laptop sebelum servis via chat?"
    ],
    "TRACKING": [
        "Mau cek status servis laptop saya nomor SRV-2026-0042",
        "Halo mau tanya laptop saya sudah selesai diservis belum ya?",
        "Cek progress servis nomor nota SRV-2026-0089",
        "Apakah pengerjaan laptop atas nama tiket SRV-2026-0120 sudah beres?",
        "Tolong cek nota servis SRV-2026-0312 dong min",
        "Kapan laptop saya nomor tanda terima SRV-2026-0155 bisa diambil?",
        "Status pengerjaan SRV-2026-0201 masih dalam antrean atau sudah dikerjakan?",
        "Cek tracking servis Asus TUF SRV-2026-0099",
        "Servisan nomor SRV-2026-0014 sudah sampai tahap apa ya?",
        "Bisa update progres laptop saya SRV-2026-0177 kak?",
        "Apakah unit Lenovo saya SRV-2026-0210 sudah selesai repasta?",
        "Cek status tiket perbaikan SRV-2026-0305",
        "Apakah teknisi sudah mulai membongkar laptop saya SRV-2026-0048?",
        "Tolong konfirmasi apakah servis SRV-2026-0189 sudah masuk tahap running test?",
        "Status nota servis SRV-2026-0073 apa ya sekarang?",
        "Kapan laptop Acer saya SRV-2026-0245 selesai diinstal ulang?",
        "Cek perkembangan servis laptop HP SRV-2026-0112",
        "Apakah laptop saya SRV-2026-0164 sudah siap diambil hari ini?",
        "Bisa minta nomor resi pengiriman balik unit servis SRV-2026-0278?",
        "Status pengerjaan nomor tiket SRV-2026-0065 kok belum berubah ya?",
        "Apakah sparepart keyboard untuk tiket SRV-2026-0222 sudah datang?",
        "Tolong dicek apakah unit saya SRV-2026-0199 sudah selesai diuji suhunya?",
        "Cek status nota servis SRV-2026-0289 atas nama pesanan kemarin",
        "Apakah saya bisa ambil unit laptop SRV-2026-0033 sore ini?",
        "Tracking servisan nomor SRV-2026-0144 dong kak",
        "Progres servis nomor SRV-2026-0256 sudah sampai mana ya?",
        "Apakah motherboard laptop saya SRV-2026-0081 berhasil diperbaiki?",
        "Cek status laptop Dell nomor tiket SRV-2026-0171",
        "Apakah unit servis SRV-2026-0294 sudah lolos quality check?",
        "Tolong info status servis SRV-2026-0138 kak",
        "Servis laptop MSI nomor nota SRV-2026-0057 sudah beres belum?",
        "Cek status tiket perbaikan layar SRV-2026-0231",
        "Apakah pengerjaan laptop kantor SRV-2026-0105 bisa dipercepat?",
        "Status tracking nota SRV-2026-0267 apakah sudah selesai dirakit?",
        "Bisa cek laptop saya SRV-2026-0182 posisinya di mana sekarang?",
        "Apakah unit SRV-2026-0029 sudah selesai dibersihkan debunya?",
        "Cek update status servis SRV-2026-0319",
        "Kapan unit laptop saya SRV-2026-0149 bisa diantar kurir ke rumah?",
        "Tolong cek nota servis SRV-2026-0091",
        "Status perbaikan laptop Asus Vivobook SRV-2026-0208",
        "Apakah servis ganti baterai SRV-2026-0077 sudah beres?",
        "Cek tracking nota perbaikan SRV-2026-0241",
        "Bisa info estimasi jam berapa unit SRV-2026-0161 selesai?",
        "Apakah running test untuk SRV-2026-0284 sudah keluar hasil suhunya?",
        "Status tiket SRV-2026-0118 sekarang bagaimana ya?",
        "Cek servis laptop Macbook SRV-2026-0052",
        "Apakah nomor nota SRV-2026-0229 sudah bisa diambil di workshop?",
        "Tolong cek progres servis laptop Lenovo Yoga SRV-2026-0193",
        "Status pengerjaan SRV-2026-0301 apakah menunggu konfirmasi biaya?",
        "Cek nota dinas kantor SRV-2026-0128",
        "Apakah ada kendala teknis pada unit saya SRV-2026-0062?",
        "Status servis nomor SRV-2026-0271 hari ini apa ya?",
        "Cek perbaikan engsel laptop HP SRV-2026-0158",
        "Apakah unit SRV-2026-0215 sudah masuk antrean teknisi meja satu?",
        "Tolong cek status garansi ulang nota SRV-2026-0085",
        "Status pengerjaan instalasi SSD SRV-2026-0248",
        "Cek tracking servis laptop gaming Acer Nitro SRV-2026-0174",
        "Apakah unit servis SRV-2026-0310 sudah diuji main game?",
        "Bisa cek status nota servis SRV-2026-0039?",
        "Kapan teknisi selesai mengecek unit SRV-2026-0262?",
        "Cek progress pengerjaan SRV-2026-0101 dong min",
        "Apakah pesanan suku cadang untuk SRV-2026-0281 sudah sampai di toko?",
        "Status servis laptop Asus ROG SRV-2026-0186",
        "Cek status tiket perbaikan adaptor charger SRV-2026-0071",
        "Apakah unit saya SRV-2026-0238 sudah bisa dibayar dan diambil?",
        "Tolong info apakah laptop SRV-2026-0141 sudah ditutup casingnya?",
        "Status pengerjaan servis berkala SRV-2026-0298",
        "Cek nota servis SRV-2026-0023 atas nama pelanggan Depok",
        "Apakah pembersihan jamur pada unit SRV-2026-0168 sudah bersih?",
        "Bisa cek kelanjutan tiket perbaikan SRV-2026-0251?",
        "Status laptop HP Pavilion SRV-2026-0115 sudah sampai tahap apa?",
        "Cek update servis SRV-2026-0308 hari ini",
        "Apakah unit SRV-2026-0096 sudah selesai di-burn test Furmark?",
        "Tolong lacak status nota servis SRV-2026-0219",
        "Kapan laptop Lenovo LOQ SRV-2026-0152 selesai dikerjakan?",
        "Cek tracking tiket perbaikan fan laptop SRV-2026-0275",
        "Apakah perbaikan port USB laptop SRV-2026-0045 sudah berhasil?",
        "Status nota servis SRV-2026-0184 apakah sudah close ticket?",
        "Bisa minta foto hasil pengerjaan unit SRV-2026-0226?",
        "Cek servisan laptop nomor SRV-2026-0131",
        "Apakah laptop saya SRV-2026-0291 siap dipickup sebelum maghrib?",
        "Tolong info status servis SRV-2026-0068",
        "Status pengerjaan SRV-2026-0243 masih menunggu teknisi ya?",
        "Cek progress servis laptop ThinkPad SRV-2026-0179",
        "Apakah penggantian pasta pendingin unit SRV-2026-0314 sudah selesai?",
        "Bisa cek nota servis SRV-2026-0083?",
        "Kapan perkiraan selesai untuk tiket servis SRV-2026-0205?",
        "Cek status laptop Axioo SRV-2026-0124",
        "Apakah unit SRV-2026-0269 sudah dikemas rapi untuk diambil?",
        "Tolong tracking pengerjaan SRV-2026-0166 dong kak",
        "Status servis nomor SRV-2026-0036 apa sekarang?",
        "Cek perkembangan perbaikan SRV-2026-0258",
        "Apakah garansi servis SRV-2026-0109 masih berlaku aktif?",
        "Tolong cek apakah unit SRV-2026-0288 sudah Ready for Pickup?",
        "Status pengerjaan servis laptop kantor SRV-2026-0147",
        "Cek nomor nota perbaikan SRV-2026-0322",
        "Apakah teknisi sudah memeriksa masalah bluescreen di SRV-2026-0196?",
        "Bisa update status perbaikan SRV-2026-0079 hari ini?",
        "Kapan saya bisa mengambil laptop dengan nota SRV-2026-0235?",
        "Cek status servis SRV-2026-0159"
    ],
    "COMPLAINT": [
        "Laptop saya makin panas setelah diservis kemarin",
        "Baut casing laptop saya hilang dua setelah diambil dari toko",
        "Kipas laptop bunyi dengung keras sekali sehabis ganti pasta pendingin",
        "Kecewa sekali servis di sini lambat dan tidak sesuai janji",
        "Layar laptop saya bergaris setelah diservis di Codeva",
        "Windows yang diinstal ulang tidak bisa diaktifkan lisensinya",
        "Saya komplain karena touchpad laptop jadi tidak berfungsi pasca bongkar",
        "Teknisi tidak hati-hati, ada lecet baru di casing atas laptop saya",
        "Laptop saya malah mati total setelah dibawa pulang dari servis",
        "Klaim garansi servis susah sekali dan dilempar-lempar",
        "Saya minta refund uang servis karena masalah laptop tidak selesai",
        "Suara speaker laptop pecah sebelah sehabis dibongkar teknisi",
        "Keyboard beberapa tombol tidak merespon setelah servis pembersihan",
        "Pasta pendingin blepotan keluar heatsink sampai kena komponen lain",
        "Hasil benchmark suhu laptop tetap 95 derajat padahal bayar paket mahal",
        "Admin lambat sekali membalas komplain kerusakan unit saya",
        "Laptop sering shutdown sendiri sehabis diganti pasta thermal",
        "Port charger jadi kendor setelah laptop diservis di sini",
        "Data pribadi saya di drive D hilang padahal pesan jangan diformat",
        "Saya sangat tidak puas dengan hasil pengerjaan teknisi hari ini",
        "Layar laptop jadi berkedip kedip setelah ganti pasta pendingin",
        "Baut engsel dipasang miring sampai casing bawah retak",
        "Laptop bau gosong waktu dinyalakan sehabis servis di konter",
        "Garansi servis katanya sebulan tapi pas klaim banyak alasan",
        "Staf toko tidak ramah dan menyalahkan pelanggan saat komplain",
        "WiFi laptop tidak bisa mendeteksi sinyal sehabis dibongkar",
        "Baterai laptop jadi cepat habis dibanding sebelum diservis",
        "Thermal pad tidak dipasang dengan benar sehingga suhu VRAM melonjak",
        "Pengerjaan molor 3 hari dari estimasi awal tanpa ada kabar",
        "Kabel fleksibel webcam putus tidak dipasang kembali dengan rapi",
        "Kipas pendingin tidak berputar sama sekali saat laptop dinyalakan",
        "Layar IPS saya ada dead pixel baru setelah penggantian thermal paste",
        "Baut casing dol dan tidak bisa dibuka lagi",
        "Sistem operasi macet di logo booting setelah instal ulang kemarin",
        "Biaya akhir ditagih lebih mahal daripada invoice estimasi awal",
        "Saya minta pertanggungjawaban teknisi yang membongkar laptop saya",
        "Antena kabel wifi terjepit baut engsel sampai sobek",
        "Thermal putty meleleh ke slot RAM dan bikin laptop hang",
        "Layanan servis sangat mengecewakan tidak profesional",
        "Laptop bunyi bip 3 kali terus mati setelah diambil dari bengkel",
        "Webcam tidak terdeteksi di Device Manager sehabis perbaikan",
        "Saya kecewa karena teknisi tidak konfirmasi sebelum ganti part",
        "Ada goresan obeng di dekat lubang baut casing belakang",
        "Performa laptop malah drop patah-patah setelah ganti thermal paste",
        "Baterai kembung tidak diinfokan saat teknisi bongkar unit",
        "Saya mau komplain ke pemilik toko atas kerjaan teknisi yang ceroboh",
        "Klip pengunci soket baterai patah dipaksa cabut",
        "Sudah komplain dari kemarin tapi belum ada solusi konkret",
        "Engsel laptop malah makin goyang dan oblak sehabis diservis",
        "Thermal paste kering tidak diganti menyeluruh masih ada kerak lama",
        "Suhu laptop idle sudah 70 derajat padahal baru servis kemarin",
        "Driver audio hilang dan suara laptop tidak keluar sama sekali",
        "Kabel charger laptop saya tertukar dengan charger tipe lain",
        "Pelayanan home service datang terlambat 2 jam tanpa pemberitahuan",
        "Kenapa nota pembayaran servis tidak dikirimkan ke nomor WhatsApp saya?",
        "Karet tatakan bawah laptop hilang satu sehabis pembersihan",
        "Saya komplain segel garansi toko sudah sobek padahal baru sampai rumah",
        "Software penting kantor saya terhapus saat teknisi instal ulang",
        "Kecepatan kipas mentok 100 persen terus tidak mau turun suaranya bising",
        "Layar laptop jadi belang ada noda putih di sudut kiri bawah",
        "Mikrofon laptop mati sehabis deep cleaning",
        "Saya merasa dibohongi mengenai merek pasta yang digunakan",
        "Laptop blue screen WHEA UNCORRECTABLE ERROR terus setelah diservis",
        "Teknisi tidak membersihkan debu heatsink dengan bersih masih kotor",
        "Slot microSD jadi tidak bisa membaca kartu sehabis casing dibongkar",
        "Tolong ganti rugi layar laptop saya yang retak di pojok",
        "Admin whatsapp sangat tidak sopan saat membalas keluhan pelanggan",
        "Servis laptop di sini membuat waktu kerja saya terbuang sia-sia",
        "Lampu indikator keyboard backlit mati sebelah",
        "Laptop panas berlebih sampai melepuh tangan saat dipakai mengetik",
        "Engsel mengeluarkan bunyi krek keras saat layar dibuka",
        "Saya menuntut perbaikan ulang secara gratis karena unit masih garansi",
        "Pasta pendingin yang dipasang sepertinya pasta abal-abal bukan yang saya pesan",
        "Unit laptop saya tertinggal baut penutup RAM di dalam bodi",
        "Windows update gagal terus dan sistem crash setelah diservis",
        "Saya minta teknisi senior yang menangani komplain saya ini",
        "Layar blank hitam hanya ada suara kipas menyala",
        "Hasil kerja sangat kasar dan tidak higienis banyak sidik jari berminyak",
        "Port HDMI tidak mengeluarkan gambar ke monitor eksternal",
        "Sudah seminggu komplain tapi status unit masih tidak jelas",
        "Kabel antena bluetooth lepas sehingga mouse wireless tidak nyambung",
        "Karet pelindung kabel display terjepit casing luar",
        "Suhu GPU tembus 90 derajat saat main game ringan",
        "Baut bagian dalam kendor dan bunyi klotok-klotok saat laptop digoyang",
        "Saya tidak mau membayar biaya tambahan untuk kesalahan teknisi",
        "Laptop freeze total saat dicolok charger",
        "Layanan pelanggan sangat buruk dalam menangani keluhan darurat",
        "Trackpad mengelupas di pinggirannya karena kena cairan pembersih keras",
        "Saya minta retur biaya karena laptop tetap tidak bisa dipakai kerja",
        "Konektor keyboard di motherboard sepertinya rusak karena ditekan paksa",
        "Pendinginan laptop tidak ada bedanya sama sekali dengan sebelum diservis",
        "Saya komplain karena unit saya dipinjamkan teknisi lain tanpa izin",
        "Stiker logo laptop sobek kena cutter saat membuka casing",
        "Pengerjaan terburu-buru sehingga banyak baut tidak terpasang lengkap",
        "Komplain saya diabaikan di chat dari tadi pagi",
        "Suhu prosesor langsung melonjak 100 derajat saat buka browser",
        "Tolong tanggung jawab atas kerusakan motherboard laptop saya",
        "Laptop tidak bisa masuk ke BIOS setelah teknisi utak-atik kemarin",
        "Kualitas pelayanan Codeva semakin menurun drastis tidak seperti dulu",
        "Saya akan tulis ulasan buruk di Google Maps jika masalah ini tidak dibereskan"
    ],
    "HUMAN_HANDOFF": [
        "0",
        "Bisa bicara dengan admin manusia?",
        "Tolong sambungkan ke customer service sekarang",
        "Saya mau chat langsung dengan teknisi yang pegang laptop saya",
        "Hubungkan ke admin sekarang",
        "Halo admin saya butuh bantuan staf manusia",
        "Tolong alihkan ke customer service bukan bot",
        "Bisa ngomong langsung sama mas teknisinya?",
        "Tolong sambungkan saya dengan PIC servis",
        "Operator tolong respon",
        "Saya mau bicara dengan owner atau manajer toko",
        "Bisa panggil staf operasional di counter?",
        "Tolong forward chat saya ke admin yang sedang bertugas",
        "Saya butuh berbicara dengan operator sekarang juga",
        "Admin tolong ambil alih percakapan ini",
        "Halo staf Codeva tolong balas chat ini secara manual",
        "Bisa telepon saya sekarang? Saya mau bicara langsung",
        "Minta kontak teknisi yang mengerjakan unit saya dong",
        "Tolong oper percakapan ini ke customer service",
        "Saya ingin berbicara dengan manusia bukan pesan otomatis",
        "Admin tolong bantu ada hal penting yang mau dibahas",
        "Tolong sambungkan ke nomor kantor toko",
        "Bisa ngobrol langsung via panggilan suara dengan admin?",
        "Tolong alihkan ke CS manusia sekarang",
        "Saya mau konsultasi khusus langsung dengan kepala teknisi",
        "Tolong minta admin konter buka chat ini",
        "Operator tolong handle tiket saya",
        "Sambungkan ke tim support Codeva",
        "Saya mau bicara dengan admin bagian keuangan",
        "Bisa hubungkan saya dengan bagian pengadaan sparepart?",
        "Tolong respon secara manual min jangan pakai template bot",
        "Saya ingin bicara dengan staf penerima barang",
        "Admin tolong balas ini ada komplain mendesak",
        "Bisa minta tolong disambungkan ke staf yang stand by di toko?",
        "Alihkan pesan ini ke admin WhatsApp resmi",
        "Tolong hubungi saya balik via panggilan WhatsApp",
        "Saya butuh penjelasan langsung dari teknisi pemeriksa",
        "Halo min bisa ambil alih obrolan ini sebentar?",
        "Tolong sambungkan dengan petugas jaga hari ini",
        "Saya mau bicara tatap muka atau video call dengan admin",
        "Operator tolong alihkan percakapan ke tim teknis",
        "Hubungkan saya dengan admin shift sore",
        "Bisa minta nomor telepon darurat admin toko?",
        "Tolong admin manusia baca pesan di atas",
        "Saya tidak mau ngobrol dengan sistem AI tolong CS manusia",
        "Sambungkan ke customer relation Codeva",
        "Bisa alihkan saya ke admin cabang Kelapa Dua?",
        "Tolong panggilkan staf admin yang online",
        "Admin tolong segera masuk ke room chat ini",
        "Saya mau diskusi teknis langsung dengan supervisor servis",
        "Tolong sambungkan ke operator pelayanan pelanggan",
        "Bisa alihkan ke human agent?",
        "Tolong matikan auto reply dan sambungkan ke admin",
        "Saya butuh respon cepat dari manusia asli",
        "Bisa bicara dengan mas Sandi atau mas Vian?",
        "Tolong sambungkan ke teknisi on-site yang bertugas",
        "Admin aktif tolong balas pesan saya",
        "Saya ingin berbicara dengan penanggung jawab garansi",
        "Tolong forward pesan saya ke meja layanan teknis",
        "Bisa bicara dengan staf kasir Codeva?",
        "Tolong oper ke agen manusia sekarang",
        "Admin tolong ambil alih ada hal yang mau saya tanyakan langsung",
        "Saya mau bicara dengan supervisor operasional Codeva",
        "Tolong alihkan ke admin aktif",
        "Bisa panggilkan teknisi yang lagi senggang di toko?",
        "Sambungkan percakapan ke meja bantuan manusia",
        "Operator tolong sambungkan ke staf layanan",
        "Saya mau konsultasi live dengan teknisi komputer",
        "Tolong hubungkan saya dengan admin piket hari ini",
        "Bisa alihkan pesan ini ke staf admin tiket SRV?",
        "Tolong CS manusia balas chat saya",
        "Sambungkan saya ke pihak manajemen toko",
        "Saya mau bicara langsung mengenai rincian biaya servis",
        "Admin mohon respon secara personal",
        "Tolong alihkan percakapan ini ke customer care",
        "Bisa disambungkan dengan teknisi software Codeva?",
        "Saya butuh arahan langsung dari orang bukan auto-bot",
        "Tolong panggil staf yang paham hardware laptop",
        "Sambungkan ke nomor telepon workshop sekarang",
        "Admin tolong baca chat dari pelanggan setia",
        "Bisa alihkan ke teknisi perbaikan motherboard?",
        "Tolong forward ke WhatsApp admin utama",
        "Saya ingin bicara dengan bagian klaim garansi servis",
        "Sambungkan ke customer service officer",
        "Tolong alihkan ke tim lapangan Codeva",
        "Bisa bicara dengan admin booking jadwal?",
        "Operator tolong oper ke admin meja depan",
        "Saya butuh respon manual dari staf Codeva Tech",
        "Tolong sambungkan ke staf yang menerima unit saya kemarin",
        "Admin toko tolong balas chat ini",
        "Bisa hubungkan langsung dengan staf senior?",
        "Tolong matikan bot ini dan hadirkan staf manusia",
        "Saya mau bertanya langsung ke teknisi yang pegang laptop Asus saya",
        "Sambungkan ke meja customer service Codeva",
        "Tolong admin manusia respon secepatnya",
        "Bisa alihkan pembicaraan ini ke PIC toko?",
        "Saya butuh berbicara langsung mengenai komplain saya",
        "Operator tolong hadirkan admin manusia",
        "Tolong sambungkan ke nomor WhatsApp pribadi teknisi",
        "Admin tolong ambil alih chat ini penting sekali"
    ],
    "GENERAL_FAQ": [
        "Toko buka jam berapa sampai jam berapa?",
        "Alamat gerai servis Codeva di mana saja ya?",
        "Apakah hari Minggu outlet Codeva buka?",
        "Metode pembayaran di Codeva bisa pakai apa saja?",
        "Apakah ada garansi setelah servis di Codeva?",
        "Bisa bayar pakai QRIS atau kartu kredit?",
        "Lokasi servis terdekat dari stasiun mana?",
        "Apakah buka saat tanggal merah dan libur nasional?",
        "Nomor WhatsApp resmi Codeva berapa?",
        "Apakah garansi servis berlaku di semua cabang?",
        "Outlet Codeva posisinya di sebelah mana dari kampus Gunadarma?",
        "Berapa lama masa garansi layanan repaste thermal paste?",
        "Apakah melayani pembayaran transfer bank BCA atau Mandiri?",
        "Bisa bayar pakai e-wallet Gopay, OVO, atau ShopeePay?",
        "Apakah menyediakan layanan antar jemput unit servis?",
        "Syarat untuk klaim garansi servis apa saja ya kak?",
        "Apakah harus bawa nota fisik saat mengambil laptop?",
        "Jam operasional teknisi on-site mulai jam berapa?",
        "Apakah Codeva melayani servis panggilan ke kantor atau rumah?",
        "Berapa hari batas maksimal pengambilan unit yang sudah selesai?",
        "Apakah ada tempat parkir motor dan mobil di workshop Codeva?",
        "Bisa bayar bertahap atau cicilan untuk biaya servis besar?",
        "Apakah buka sampai malam di hari kerja?",
        "Bagaimana cara daftar menjadi member Codeva Universal Pass?",
        "Apa saja keuntungan dan promo member Codeva?",
        "Berapa lama garansi untuk pemasangan sparepart baru?",
        "Apakah nota pembayaran bisa diterbitkan dalam bentuk invoice PDF resmi?",
        "Lokasi workshop persisnya patokannya apa ya kak?",
        "Apakah melayani pelanggan dari luar kota via ekspedisi JNE atau J&T?",
        "Bagaimana prosedur keamanan segel garansi Codeva?",
        "Apakah hari Sabtu toko buka normal?",
        "Bisakah saya menunggu di toko selama laptop dibersihkan?",
        "Apakah ada ruang tunggu ber-AC dan wifi gratis di workshop?",
        "Nomor rekening resmi Codeva atas nama siapa ya?",
        "Apakah ada biaya pembatalan jika laptop tidak jadi diservis?",
        "Bagaimana cara pembayaran lewat QRIS toko?",
        "Apakah menyediakan nota bertanda tangan dan stempel basah?",
        "Bisa bayar pakai kartu debit bank apa saja?",
        "Apakah toko buka saat jam istirahat siang salat Jumat?",
        "Patokan gerbang samping kampus E Gunadarma sebelah mana?",
        "Apakah bisa booking jadwal servis beberapa hari sebelumnya?",
        "Berapa nomor telepon customer care resmi yang bisa dihubungi?",
        "Apakah ada batas minimal biaya servis untuk pembayaran non-tunai?",
        "Masa garansi servis dihitung sejak tanggal selesai atau tanggal unit diambil?",
        "Apakah melayani servis laptop di hari libur cuti bersama?",
        "Bisa minta invoice terpisah untuk klaim kantor atau perusahaan?",
        "Apakah toko buka dari pagi jam 9?",
        "Bagaimana cara cek keaslian segel garansi servis Codeva?",
        "Apakah ada cabang Codeva di luar Depok dan Jakarta?",
        "Bisa minta rincian syarat dan ketentuan layanan garansi Codeva?",
        "Apakah menerima pembayaran tunai atau cash langsung di kasir?",
        "Workshop Codeva buka sampai jam berapa di akhir pekan?",
        "Apakah ada biaya transportasi tambahan untuk layanan panggilan ke rumah?",
        "Berapa biaya penanganan jika unit dibatalkan setelah diagnosa?",
        "Apakah data pelanggan dijamin aman dan terjaga kerahasiaannya?",
        "Bagaimana cara mengumpulkan poin Codeva Universal Pass?",
        "Apakah poin member bisa kedaluwarsa jika tidak dipakai?",
        "Bisa minta share lokasi Google Maps gerai Codeva?",
        "Apakah tersedia colokan listrik di ruang tunggu pelanggan?",
        "Apakah melayani konsultasi spesifikasi laptop sebelum servis secara gratis?",
        "Berapa kontak admin yang bisa dihubungi untuk kerja sama perusahaan?",
        "Apakah nota digital via WhatsApp diakui untuk klaim garansi?",
        "Bisa datang langsung ke toko tanpa janjian terlebih dahulu?",
        "Apakah ada biaya parkir di depan outlet Codeva?",
        "Jam berapa workshop tutup di hari Jumat?",
        "Apakah ada potongan harga khusus mahasiswa Gunadarma?",
        "Apakah garansi hangus jika segel toko rusak atau robek?",
        "Bagaimana aturan pengembalian barang titipan seperti tas dan charger?",
        "Apakah menerima transfer antarbank tanpa biaya admin?",
        "Bisa minta kartu nama atau brosur layanan Codeva?",
        "Apakah workshop Codeva ramah disabilitas dan mudah diakses?",
        "Berapa maksimal orang yang boleh menunggu di ruang tunggu?",
        "Apakah melayani servis di luar jam operasional dengan janjian khusus?",
        "Bagaimana kebijakan jika nota fisik tanda terima hilang?",
        "Apakah bisa verifikasi pengambilan unit cukup dengan nomor WhatsApp?",
        "Bisa bayar servis pakai QRIS dari aplikasi bank digital seperti BCA Digital atau Blu?",
        "Berapa lama batas waktu respon admin saat jam kerja?",
        "Apakah buka di tanggal merah tahun baru dan hari raya?",
        "Bisa janjian servis di tempat umum seperti kafe Janji Jiwa depan kampus H?",
        "Apakah Codeva menyediakan layanan emergency servis malam hari?",
        "Bagaimana cara mengecek poin member yang sudah terkumpul?",
        "Berapa nomor WhatsApp bot pelacak status servis?",
        "Apakah ada tanda terima resmi yang dikirim ke email pelanggan?",
        "Bisa minta bukti foto kondisi komponen sebelum dan sesudah dibersihkan?",
        "Apakah teknisi Codeva sudah tersertifikasi profesional?",
        "Bagaimana alur jika ingin komplain terkait pelayanan staf?",
        "Apakah ada garansi uang kembali jika perbaikan tidak berhasil?",
        "Bisa request invoice cetak ukuran thermal 80mm dan ukuran A4?",
        "Workshop Codeva berdiri sejak tahun berapa?",
        "Apakah ada batas minimal pembelian sparepart di konter?",
        "Bisa titip laptop beberapa hari sebelum jadwal pengerjaan servis?",
        "Apakah buka setiap hari dari Senin sampai Minggu?",
        "Bagaimana cara membatalkan jadwal servis home service?",
        "Apakah ada biaya reschedule atau ubah jam booking servis?",
        "Bisa minta stempel lunas pada invoice servis?",
        "Apakah ada program referral jika mengajak teman servis di Codeva?",
        "Bagaimana cara mengetahui teknisi yang akan menangani laptop saya?",
        "Apakah Codeva memiliki website resmi untuk cek profil perusahaan?",
        "Bisa bayar sebagian tunai dan sisanya transfer bank?",
        "Apa saja saluran resmi media sosial Codeva Tech?"
    ],
    "OUT_OF_SCOPE": [
        "Rekomendasi resep masak nasi goreng enak",
        "Bagaimana cara membuat website menggunakan React?",
        "Siapa presiden Amerika Serikat sekarang?",
        "Cuaca hari ini di Jakarta cerah atau hujan?",
        "Berapa skor pertandingan sepak bola semalam?",
        "Tolong buatkan puisi tentang bunga mawar",
        "Harga emas hari ini naik atau turun?",
        "Cara mengatasi sakit kepala sebelah",
        "Siapa penemu bahasa pemrograman Python?",
        "Tips merawat tanaman hias di dalam ruangan",
        "Berapa jarak dari bumi ke matahari?",
        "Rekomendasi film horor Indonesia yang sedang tayang di bioskop",
        "Bagaimana rumus menghitung luas lingkaran?",
        "Apa ibukota negara Australia?",
        "Tolong terjemahkan kalimat ini ke dalam bahasa Jepang",
        "Cara membuat kopi susu gula aren yang creamy",
        "Berapa kurs dollar Amerika terhadap rupiah hari ini?",
        "Siapa pemenang piala dunia sepak bola 2022?",
        "Lirik lagu Bohemian Rhapsody Queen",
        "Tips cara menurunkan berat badan 5 kg dalam sebulan",
        "Bagaimana cara kerja mesin mobil listrik Tesla?",
        "Tolong tuliskan kode HTML untuk membuat tabel",
        "Apa penyebab terjadinya gempa bumi vulkanik?",
        "Rekomendasi tempat wisata pantai di Bali yang sepi",
        "Siapa nama astronot pertama yang mendarat di bulan?",
        "Bagaimana cara melatih anjing agar tidak buang air sembarangan?",
        "Berapa tinggi gunung Everest?",
        "Cara membersihkan noda minyak pada pakaian putih",
        "Apa fungsi vitamin C bagi daya tahan tubuh manusia?",
        "Tolong jelaskan teori relativitas Einstein secara sederhana",
        "Siapa pelukis lukisan Mona Lisa?",
        "Rekomendasi buku novel fiksi ilmiah terbaik",
        "Bagaimana cara mengedit video di aplikasi CapCut?",
        "Apa perbedaan planet Mars dan planet Jupiter?",
        "Tips cara menabung untuk membeli rumah pertama",
        "Berapa jumlah provinsi di Indonesia saat ini?",
        "Cara merawat kucing persia yang bulunya rontok",
        "Siapa pencipta lagu kebangsaan Indonesia Raya?",
        "Bagaimana cara menanam cabai di pot pekarangan rumah?",
        "Apa hewan darat tercepat di dunia?",
        "Rekomendasi merk sepatu lari yang empuk untuk pemula",
        "Bagaimana cara bermain alat musik gitar untuk pemula?",
        "Apa perbedaan motor matic injeksi dan karburator?",
        "Tolong buatkan contoh surat lamaran kerja bahasa Inggris",
        "Siapa penemu lampu pijar listrik?",
        "Cara membuat kue bolu pandan kukus yang lembut",
        "Berapa kedalaman palung Mariana di samudera pasifik?",
        "Apa perbedaan cuaca dan iklim dalam geografi?",
        "Tips interview kerja agar lolos di perusahaan multinasional",
        "Bagaimana cara menghilangkan kantung mata panda?",
        "Siapa juara liga champions Eropa tahun lalu?",
        "Rekomendasi anime romance comedy yang tamat",
        "Bagaimana proses metamorfosis ulat menjadi kupu-kupu?",
        "Apa candi Buddha terbesar di dunia?",
        "Cara menghilangkan bau sepatu tanpa dicuci",
        "Berapa kebutuhan air putih per hari untuk orang dewasa?",
        "Siapa pendiri perusahaan teknologi Apple?",
        "Bagaimana cara memainkan catur pembukaan Sisilia?",
        "Apa manfaat minyak zaitun untuk kesehatan rambut?",
        "Tolong buatkan caption Instagram tentang keindahan senja",
        "Siapa nama raja Inggris yang bertahta saat ini?",
        "Bagaimana cara membersihkan kacamata yang buram?",
        "Rekomendasi makanan khas Sunda yang enak di Bandung",
        "Berapa kecepatan cahaya dalam ruang hampa?",
        "Apa perbedaan ikan air tawar dan ikan air laut?",
        "Cara mengusir nyamuk di kamar secara alami",
        "Siapa penemu telepon genggam pertama di dunia?",
        "Bagaimana cara menata kamar tidur sempit agar terlihat luas?",
        "Apa arti mimpi melihat air terjun jernih?",
        "Rekomendasi podcast Spotify yang membahas cerita horor",
        "Bagaimana cara membuat origami burung bangau?",
        "Siapa sutradara film Avatar dan Titanic?",
        "Berapa lama masa hidup pohon beringin?",
        "Cara merawat jaket kulit asli agar tidak mengelupas",
        "Apa nama samudra terluas di bumi?",
        "Tips menjaga kesehatan gigi dan gusi anak",
        "Bagaimana cara memilih buah semangka yang manis?",
        "Siapa tokoh pahlawan yang ada di uang seratus ribu rupiah?",
        "Berapa banyak gigi susu pada anak kecil?",
        "Cara membersihkan layar TV LED tanpa tergores",
        "Apa perbedaan teh hijau dan teh hitam?",
        "Bagaimana cara kerja fotosintesis pada daun tumbuhan?",
        "Rekomendasi tempat makan bakso enak di Malang",
        "Siapa presiden pertama Republik Indonesia?",
        "Berapa lama waktu penerbangan dari Jakarta ke Tokyo?",
        "Cara mengasah pisau dapur agar tajam kembali",
        "Apa benua terkecil di dunia?",
        "Tips mengatasi grogi saat berbicara di depan umum",
        "Bagaimana cara membuat pupuk kompos dari sisa makanan?",
        "Siapa vokalis band Coldplay?",
        "Berapa jumlah senar pada biola standar?",
        "Cara menghilangkan bekas lem stiker di kaca jendela",
        "Apa vitamin yang baik untuk kesehatan mata?",
        "Rekomendasi game mobile offline pengusir bosan",
        "Bagaimana cara mengukur suhu ruangan tanpa termometer?",
        "Siapa pencipta karakter kartun Mickey Mouse?",
        "Berapa lama waktu tidur ideal untuk remaja?",
        "Cara merawat tanaman kaktus sukulen agar tidak busuk",
        "Apa nama sungai terpanjang di Indonesia?",
        "Tolong buatkan pantun jenaka empat baris"
    ]
}

intent_rows = []
for label, texts in intents_data.items():
    assert len(texts) == 100, f"Label {label} must have exactly 100 samples, got {len(texts)}"
    for t in texts:
        intent_rows.append({"text": t, "intent": label})

random.shuffle(intent_rows)
print(f"Generated {len(intent_rows)} intent classification examples.")


# ==============================================================================
# 2. SERVICE DURATION REGRESSION (service_duration_synthetic.csv)
# Target: actual_duration_minutes (and duration_minutes alias)
# Features:
#   - service_category & service_category_code: CLEANING_THERMAL, HARDWARE_REPAIR, OS_SOFTWARE, DIAGNOSTIC
#   - device_type: Gaming Laptop, Ultrabook/Office Laptop, MacBook, Desktop PC
#   - device_brand: Asus, Lenovo, Acer, HP, Dell, Apple, MSI
#   - service_tier: Starter, The Next, Performance, Standard
#   - service_location: In-Store, On-Site
#   - parts_replaced_count: 0 to 3
#   - has_hardware_replacement: 1 if parts_replaced_count > 0 else 0
#   - device_age_years: 0.5 to 7.0
#   - dust_severity: Light, Moderate, Heavy
#   - technician_experience_years: 1 to 8
#   - reported_issue_length: 15 to 80 characters
# ==============================================================================

NUM_DURATION_SAMPLES = 1200
service_categories = ["CLEANING_THERMAL", "HARDWARE_REPAIR", "OS_SOFTWARE", "DIAGNOSTIC"]
device_types = ["Gaming Laptop", "Ultrabook/Office Laptop", "MacBook", "Desktop PC"]
service_locations = ["In-Store", "On-Site"]
dust_severities = ["Light", "Moderate", "Heavy"]

brand_distribution = {
    "Gaming Laptop": (["Asus", "Lenovo", "Acer", "MSI", "HP"], [0.35, 0.25, 0.15, 0.15, 0.10]),
    "Ultrabook/Office Laptop": (["Asus", "Lenovo", "Acer", "HP", "Dell"], [0.30, 0.25, 0.20, 0.15, 0.10]),
    "MacBook": (["Apple"], [1.0]),
    "Desktop PC": (["Asus", "Lenovo", "Dell", "HP", "MSI"], [0.25, 0.25, 0.20, 0.15, 0.15])
}

duration_rows = []
for i in range(NUM_DURATION_SAMPLES):
    cat = random.choices(service_categories, weights=[0.55, 0.20, 0.15, 0.10])[0]
    dev = random.choices(device_types, weights=[0.45, 0.40, 0.10, 0.05])[0]
    brands, b_weights = brand_distribution[dev]
    brand = random.choices(brands, weights=b_weights)[0]
    loc = random.choices(service_locations, weights=[0.70, 0.30])[0]
    dust = random.choices(dust_severities, weights=[0.25, 0.50, 0.25])[0]

    if cat == "CLEANING_THERMAL":
        tier = random.choice(["Starter", "The Next", "Performance"])
        parts_count = 0 if random.random() < 0.85 else 1
    elif cat == "HARDWARE_REPAIR":
        tier = "Standard"
        parts_count = random.choices([1, 2, 3], weights=[0.7, 0.25, 0.05])[0]
    elif cat == "OS_SOFTWARE":
        tier = random.choice(["Standard", "The Next"])
        parts_count = 0 if random.random() < 0.90 else 1
    else:  # DIAGNOSTIC
        tier = "Standard"
        parts_count = 0

    has_replacement = 1 if parts_count > 0 else 0
    tech_exp = random.randint(1, 8)
    dev_age = round(random.uniform(0.5, 7.0), 1)
    issue_length = random.randint(18, 75)

    base_map = {
        "DIAGNOSTIC": 30.0,
        "CLEANING_THERMAL": 55.0,
        "OS_SOFTWARE": 50.0,
        "HARDWARE_REPAIR": 85.0
    }
    dur = base_map[cat]

    if dev == "Gaming Laptop":
        dur += 20.0
    elif dev == "MacBook":
        dur += 18.0
    elif dev == "Desktop PC":
        dur += 5.0

    if tier == "The Next":
        dur += 10.0
    elif tier == "Performance":
        dur += 15.0

    if loc == "On-Site":
        dur += 15.0

    if dust == "Moderate":
        dur += 8.0
    elif dust == "Heavy":
        dur += 16.0

    dur += parts_count * 15.0
    dur += dev_age * 2.5
    dur -= tech_exp * 3.0

    noise = random.gauss(0, 5.0)
    final_dur = round(max(20.0, dur + noise), 1)

    duration_rows.append({
        "service_category": cat,
        "service_category_code": cat,
        "device_type": dev,
        "device_brand": brand,
        "service_tier": tier,
        "service_location": loc,
        "parts_replaced_count": parts_count,
        "has_hardware_replacement": has_replacement,
        "device_age_years": dev_age,
        "dust_severity": dust,
        "technician_experience_years": tech_exp,
        "reported_issue_length": issue_length,
        "actual_duration_minutes": final_dur,
        "duration_minutes": final_dur
    })

print(f"Generated {len(duration_rows)} service duration regression examples.")


# ==============================================================================
# 3. SERVICE DEMAND FORECASTING (service_demand_synthetic.csv)
# 821 days: 2024-01-01 to 2026-03-31
# 4 categories per day -> 3,284 rows
# Strictly chronological.
# Features: date, service_category, demand_count, service_count, day_of_week,
#           is_weekend, is_holiday, academic_phase, promo_active,
#           lag_1_day, lag_7_days, rolling_mean_7d
# ==============================================================================

start_date = datetime.date(2024, 1, 1)
end_date = datetime.date(2026, 3, 31)
delta_days = (end_date - start_date).days + 1

categories_weights = {
    "CLEANING_THERMAL": 5.0,
    "HARDWARE_REPAIR": 1.8,
    "OS_SOFTWARE": 1.5,
    "DIAGNOSTIC": 1.0
}

# Notable Indonesian public holidays (approximate calendar flags)
holidays_set = {
    # 2024
    datetime.date(2024, 1, 1), datetime.date(2024, 2, 8), datetime.date(2024, 2, 10),
    datetime.date(2024, 3, 11), datetime.date(2024, 3, 29), datetime.date(2024, 4, 10),
    datetime.date(2024, 4, 11), datetime.date(2024, 5, 1), datetime.date(2024, 5, 9),
    datetime.date(2024, 5, 23), datetime.date(2024, 6, 1), datetime.date(2024, 6, 17),
    datetime.date(2024, 7, 7), datetime.date(2024, 8, 17), datetime.date(2024, 9, 16),
    datetime.date(2024, 12, 25),
    # 2025
    datetime.date(2025, 1, 1), datetime.date(2025, 1, 27), datetime.date(2025, 1, 29),
    datetime.date(2025, 3, 29), datetime.date(2025, 3, 31), datetime.date(2025, 4, 1),
    datetime.date(2025, 4, 18), datetime.date(2025, 5, 1), datetime.date(2025, 5, 12),
    datetime.date(2025, 5, 29), datetime.date(2025, 6, 1), datetime.date(2025, 6, 6),
    datetime.date(2025, 6, 27), datetime.date(2025, 8, 17), datetime.date(2025, 9, 5),
    datetime.date(2025, 12, 25),
    # 2026
    datetime.date(2026, 1, 1), datetime.date(2026, 1, 16), datetime.date(2026, 2, 17),
    datetime.date(2026, 3, 19), datetime.date(2026, 3, 20), datetime.date(2026, 3, 21)
}

# Pre-generate daily demand series per category to compute chronological lags
cat_series = {cat: [] for cat in categories_weights}

current_date = start_date
dates_list = []
dow_multipliers = [0.95, 0.85, 0.85, 0.95, 1.25, 1.45, 1.30]

for d_idx in range(delta_days):
    dt = current_date
    dates_list.append(dt)
    dow = dt.weekday()
    is_weekend = 1 if dow in [4, 5, 6] else 0
    is_holiday = 1 if dt in holidays_set else 0
    month = dt.month

    if month in [2, 3, 9, 10]:
        academic_phase = "SEMESTER_START_RUSH"
        academic_multiplier = 1.35
    elif month in [1, 6]:
        academic_phase = "EXAM_PERIOD"
        academic_multiplier = 0.75
    elif month in [7, 8]:
        academic_phase = "SEMESTER_BREAK"
        academic_multiplier = 0.95
    else:
        academic_phase = "REGULAR_SEMESTER"
        academic_multiplier = 1.05

    dow_factor = dow_multipliers[dow]
    growth_factor = 1.0 + (d_idx / delta_days) * 0.25
    promo_active = 1 if (dt.day in [1, 2, 3, 4, 5, 25, 26, 27, 28]) else 0
    promo_multiplier = 1.20 if promo_active else 1.0

    for cat, base_mean in categories_weights.items():
        expected_demand = base_mean * dow_factor * academic_multiplier * growth_factor * promo_multiplier
        if cat == "CLEANING_THERMAL" and academic_phase == "SEMESTER_START_RUSH":
            expected_demand *= 1.20
        elif cat == "OS_SOFTWARE" and dt.day in [1, 2, 3]:
            expected_demand *= 1.15

        noise = random.gauss(0, math.sqrt(max(1.0, expected_demand)))
        demand_count = max(0, int(round(expected_demand + noise)))
        cat_series[cat].append({
            "date": dt.strftime("%Y-%m-%d"),
            "demand_count": demand_count,
            "day_of_week": dow,
            "is_weekend": is_weekend,
            "is_holiday": is_holiday,
            "academic_phase": academic_phase,
            "promo_active": promo_active
        })

    current_date += datetime.timedelta(days=1)

# Now calculate lag_1, lag_7, rolling_mean_7d per category
for cat in categories_weights:
    records = cat_series[cat]
    base_default = categories_weights[cat]
    for idx, rec in enumerate(records):
        # lag_1_day: demand from 1 day prior
        rec["lag_1_day"] = records[idx - 1]["demand_count"] if idx >= 1 else int(round(base_default))
        # lag_7_days: demand from 7 days prior
        rec["lag_7_days"] = records[idx - 7]["demand_count"] if idx >= 7 else int(round(base_default))
        # rolling_mean_7d: average demand from past 7 days (idx-7 to idx-1)
        if idx >= 7:
            past_7 = [records[k]["demand_count"] for k in range(idx - 7, idx)]
            rec["rolling_mean_7d"] = round(sum(past_7) / 7.0, 2)
        elif idx > 0:
            past = [records[k]["demand_count"] for k in range(0, idx)]
            rec["rolling_mean_7d"] = round(sum(past) / len(past), 2)
        else:
            rec["rolling_mean_7d"] = round(base_default, 2)

# Interleave records chronologically by date
demand_rows = []
for d_idx in range(delta_days):
    for cat in ["CLEANING_THERMAL", "HARDWARE_REPAIR", "OS_SOFTWARE", "DIAGNOSTIC"]:
        rec = cat_series[cat][d_idx]
        demand_rows.append({
            "date": rec["date"],
            "service_category": cat,
            "demand_count": rec["demand_count"],
            "service_count": rec["demand_count"],
            "day_of_week": rec["day_of_week"],
            "is_weekend": rec["is_weekend"],
            "is_holiday": rec["is_holiday"],
            "academic_phase": rec["academic_phase"],
            "promo_active": rec["promo_active"],
            "lag_1_day": rec["lag_1_day"],
            "lag_7_days": rec["lag_7_days"],
            "rolling_mean_7d": rec["rolling_mean_7d"]
        })

print(f"Generated {len(demand_rows)} service demand forecasting records (821 days * 4 categories).")


# ==============================================================================
# 4. SPAREPART DEMAND FORECASTING (sparepart_demand_synthetic.csv)
# 821 days: 2024-01-01 to 2026-03-31
# 7 categories per day -> 5,747 rows
# Strictly chronological.
# Features: date, part_sku, sparepart_category, part_category,
#           units_demanded, weekly_consumption, stock_available,
#           current_stock_level, lead_time_days, unit_cost_idr,
#           is_weekend, historical_consumption_4w
# ==============================================================================

sparepart_categories = {
    "Thermal Paste & Compound": {"sku": "SP-THM-01", "base": 6.5, "lead_time": 2, "cost": 45000},
    "Thermal Pad & Putty": {"sku": "SP-PAD-01", "base": 3.2, "lead_time": 3, "cost": 65000},
    "SSD Storage": {"sku": "SP-SSD-01", "base": 1.4, "lead_time": 4, "cost": 450000},
    "RAM Memory": {"sku": "SP-RAM-01", "base": 1.2, "lead_time": 3, "cost": 350000},
    "Cooling Fans": {"sku": "SP-FAN-01", "base": 0.8, "lead_time": 5, "cost": 120000},
    "Laptop Battery": {"sku": "SP-BAT-01", "base": 0.7, "lead_time": 6, "cost": 380000},
    "Keyboards & Display Panels": {"sku": "SP-DSP-01", "base": 0.5, "lead_time": 7, "cost": 550000}
}

sp_series = {cat: [] for cat in sparepart_categories}
current_date = start_date

for d_idx in range(delta_days):
    dt = current_date
    dow = dt.weekday()
    is_weekend = 1 if dow in [4, 5, 6] else 0
    month = dt.month

    growth_factor = 1.0 + (d_idx / delta_days) * 0.20
    dow_multipliers = [0.90, 0.85, 0.85, 0.95, 1.20, 1.40, 1.30]
    dow_factor = dow_multipliers[dow]

    if month in [2, 3, 9, 10]:
        upgrade_season = 1.40
        thermal_season = 1.30
    elif month in [1, 6]:
        upgrade_season = 0.70
        thermal_season = 0.80
    else:
        upgrade_season = 1.00
        thermal_season = 1.05

    for sp_cat, info in sparepart_categories.items():
        base = info["base"]
        season = thermal_season if "Thermal" in sp_cat else upgrade_season
        expected_units = base * dow_factor * season * growth_factor

        noise = random.gauss(0, math.sqrt(max(0.5, expected_units)))
        units_demanded = max(0, int(round(expected_units + noise)))

        target_stock = int(round(base * 10 * season))
        stock_available = max(units_demanded + 1, target_stock + random.randint(-3, 5))

        sp_series[sp_cat].append({
            "date": dt.strftime("%Y-%m-%d"),
            "part_sku": info["sku"],
            "units_demanded": units_demanded,
            "stock_available": stock_available,
            "lead_time_days": info["lead_time"],
            "unit_cost_idr": info["cost"],
            "is_weekend": is_weekend
        })

    current_date += datetime.timedelta(days=1)

# Calculate weekly_consumption (sum of past 7 days) and historical_consumption_4w (sum of past 28 days)
for sp_cat in sparepart_categories:
    records = sp_series[sp_cat]
    base_val = sparepart_categories[sp_cat]["base"]
    for idx, rec in enumerate(records):
        # weekly_consumption: sum of past 7 days
        start_w = max(0, idx - 6)
        rec["weekly_consumption"] = sum(records[k]["units_demanded"] for k in range(start_w, idx + 1))
        # historical_consumption_4w: sum of past 28 days
        start_4w = max(0, idx - 27)
        rec["historical_consumption_4w"] = sum(records[k]["units_demanded"] for k in range(start_4w, idx + 1))

# Interleave chronologically
sparepart_rows = []
for d_idx in range(delta_days):
    for sp_cat in sparepart_categories:
        rec = sp_series[sp_cat][d_idx]
        sparepart_rows.append({
            "date": rec["date"],
            "part_sku": rec["part_sku"],
            "sparepart_category": sp_cat,
            "part_category": sp_cat,
            "units_demanded": rec["units_demanded"],
            "weekly_consumption": rec["weekly_consumption"],
            "stock_available": rec["stock_available"],
            "current_stock_level": rec["stock_available"],
            "lead_time_days": rec["lead_time_days"],
            "unit_cost_idr": rec["unit_cost_idr"],
            "is_weekend": rec["is_weekend"],
            "historical_consumption_4w": rec["historical_consumption_4w"]
        })

print(f"Generated {len(sparepart_rows)} sparepart demand forecasting records (821 days * 7 categories).")


# ==============================================================================
# WRITE FILES DIRECTLY TO SYNTHETIC DATASET DIRECTORY
# ==============================================================================

# 1. intent_synthetic.csv
intent_path = SYNTHETIC_DIR / "intent_synthetic.csv"
with open(intent_path, mode="w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["text", "intent"])
    writer.writeheader()
    writer.writerows(intent_rows)
print(f"Saved: {intent_path} ({len(intent_rows)} rows)")

# 2. service_duration_synthetic.csv
duration_path = SYNTHETIC_DIR / "service_duration_synthetic.csv"
duration_fields = [
    "service_category", "service_category_code", "device_type", "device_brand",
    "service_tier", "service_location", "parts_replaced_count",
    "has_hardware_replacement", "device_age_years", "dust_severity",
    "technician_experience_years", "reported_issue_length",
    "actual_duration_minutes", "duration_minutes"
]
with open(duration_path, mode="w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=duration_fields)
    writer.writeheader()
    writer.writerows(duration_rows)
print(f"Saved: {duration_path} ({len(duration_rows)} rows)")

# 3. service_demand_synthetic.csv
demand_path = SYNTHETIC_DIR / "service_demand_synthetic.csv"
demand_fields = [
    "date", "service_category", "demand_count", "service_count",
    "day_of_week", "is_weekend", "is_holiday", "academic_phase",
    "promo_active", "lag_1_day", "lag_7_days", "rolling_mean_7d"
]
with open(demand_path, mode="w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=demand_fields)
    writer.writeheader()
    writer.writerows(demand_rows)
print(f"Saved: {demand_path} ({len(demand_rows)} rows)")

# 4. sparepart_demand_synthetic.csv
sparepart_path = SYNTHETIC_DIR / "sparepart_demand_synthetic.csv"
sparepart_fields = [
    "date", "part_sku", "sparepart_category", "part_category",
    "units_demanded", "weekly_consumption", "stock_available",
    "current_stock_level", "lead_time_days", "unit_cost_idr",
    "is_weekend", "historical_consumption_4w"
]
with open(sparepart_path, mode="w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=sparepart_fields)
    writer.writeheader()
    writer.writerows(sparepart_rows)
print(f"Saved: {sparepart_path} ({len(sparepart_rows)} rows)")

print("All 4 synthetic datasets generated successfully.")
