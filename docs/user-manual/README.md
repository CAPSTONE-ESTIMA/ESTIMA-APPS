# User Manual ESTIMA

Panduan ini disusun per peran. Tangkapan layar menggunakan data demo, sehingga angka pada proyek Anda akan berbeda.

1. [Memulai](#memulai)
2. [Administrator](#administrator)
3. [Project Manager](#project-manager)
4. [Project Control](#project-control)
5. [Supervisor](#supervisor)
6. [Inspector](#inspector)
7. [Warehouse](#warehouse)
8. [Management](#management)
9. [Kendala umum](#kendala-umum)

## Memulai

1. Buka alamat aplikasi, lalu masukkan email dan kata sandi dari administrator.
2. Pilih proyek pada kotak di bagian atas. Semua modul mengikuti proyek yang dipilih.
3. Buka modul dari menu kiri. Menu yang tampil mengikuti peran Anda di proyek tersebut.
4. Pilih **Sign out** setelah selesai, terutama pada perangkat bersama.

Kata sandi hanya dapat diatur ulang oleh administrator.

Istilah yang sering muncul:

| Istilah | Arti |
| --- | --- |
| Approved | Progress yang sudah disetujui dan dihitung sebagai realisasi |
| Pending | Progress yang sudah diajukan tetapi belum diputuskan |
| Planned | Target sampai saat ini |
| Overrun | Kuantitas yang melebihi Contract Qty |
| ScaffTag | Tanda kelayakan scaffold: Green siap dipakai, Yellow terbatas, Red tidak boleh dipakai |

## Administrator

### Membuat akun

1. Buka **Administration**, tab **Akun Staff**.
2. Isi nama, email, dan kata sandi awal minimal 12 karakter.
3. Pilih **Buat Akun Staff**. Akun dapat langsung digunakan untuk login.
4. Tambahkan akun tersebut ke proyek agar pengguna dapat melihat data.

![Halaman pembuatan akun](img/admin-akun.png)

## Project Manager

### Membuat proyek

1. Buka **Projects & Config**, lalu pilih **Tambah Proyek**.
2. Isi kode, nama, klien, lokasi, serta tanggal mulai dan selesai.
3. Simpan. Proyek baru langsung menjadi proyek aktif.

![Daftar proyek](img/pm-proyek.png)

### Mengatur konfigurasi

1. Pilih **Detail** pada proyek.
2. Atur siklus inspeksi, modul yang digunakan, basis bobot, kebijakan overrun, dan tarif.
3. Simpan konfigurasi.

Siklus inspeksi tidak boleh lebih panjang dari durasi proyek. Modul yang dimatikan hilang dari menu semua anggota proyek, tetapi datanya tidak dihapus. Tarif yang dikosongkan membuat rekap biaya tertulis "Belum tersedia".

![Konfigurasi proyek](img/pm-konfigurasi.png)

### Menambahkan anggota

Pada halaman Detail, pilih pengguna dan perannya di bagian **Project Membership**, lalu tambahkan. Satu orang dapat memiliki peran berbeda pada proyek berbeda.

### Memeriksa riwayat perubahan

Buka **Administration**, tab **Audit Trail**. Gunakan pencarian atau filter, lalu pilih **Diff** untuk melihat nilai sebelum dan sesudah perubahan. Riwayat tidak dapat diubah atau dihapus.

![Audit Trail](img/pm-audit.png)

## Project Control

### Menyusun WBS dan Work Item

1. Buka **WBS & Work Items**, tab **Struktur WBS**, lalu tambahkan area dan work package.
2. Buka tab **Work Items Kontrak**, lalu isi kode, satuan, Contract Qty, bobot, dan target.

Node yang masih memiliki sub-node atau Work Item tidak dapat dihapus.

![Struktur WBS](img/pc-wbs.png)

### Meninjau progress

1. Buka **Planning & Progress**, bagian **Antrian Review Progress**.
2. Buka tautan evidence dan cocokkan dengan kuantitas.
3. Pilih **Setujui**, atau **Kembalikan** dengan alasan minimal 3 karakter.

Pihak yang memutuskan mengikuti konfigurasi proyek, yaitu Project Control atau Project Manager.

![Antrian review](img/pc-review.png)

### Mengatur mapping Excel per proyek

Setiap proyek memiliki Import Profile sendiri, sehingga format Excel yang berbeda tidak memerlukan perubahan kode.

1. Buka **Excel Integration**, lalu pilih tab **Profiles Mapping**.
2. Pilih **Baca File** dan unggah contoh file dari client. Pilih sheet, lalu klik nomor baris yang berisi judul kolom.
3. Isi setiap field dengan judul kolom atau posisinya. `[K]` berarti kolom K, `[A6]` berarti satu sel tetap, dan `[B]+[C]` berarti gabungan dua kolom.
4. Untuk sheet per periode, gunakan `*` pada Sheet Name, misalnya `WP-*`.
5. Atur baris yang dibaca dan format kode. Kode hasil mapping harus sama dengan Item Code di WBS.
6. Simpan profil, lalu uji di tab **Import Staging**. Data produksi tidak berubah pada tahap ini.

Proyek yang kode, nama, atau client-nya memuat kata "Shell" dapat memakai tombol **Pasang Preset Project Shell**. Preset ini membaca sheet mingguan `WP-n` dan mengubah nomor item 7 menjadi `INS-007`.

### Mengekspor laporan progress

1. Buka **Excel Integration**, lalu pilih **Export Laporan**.
2. Pilih templat dan periode.
3. Pilih **Export .xlsx**.

| Templat | Isi |
| --- | --- |
| Weekly Quantity Progress | Kuantitas harian dalam satu minggu |
| Monthly Quantity Progress | Rekap empat minggu |
| Weighted Progress | Progress tertimbang seluruh Work Item |
| Full Multi-Sheet Workbook | Seluruh lembar di atas dalam satu berkas |

Tombol **Unduh contoh** menghasilkan workbook berisi Work Item proyek aktif sebagai contoh format import.

![Export laporan](img/pc-export.png)

### Membuat laporan

Buka **Reports & Cost Recap** untuk melihat ringkasan. Pilih **Cetak / Simpan PDF** atau unduh laporan yang diperlukan.

![Laporan proyek](img/pc-reports.png)

## Supervisor

### Mencatat scaffold

1. Buka **Scaffolding**, lalu pilih **Tambah Scaffold**.
2. Isi lokasi, dimensi, dan tanggal inspeksi. Volume serta tanggal inspeksi berikutnya dihitung otomatis.
3. Perbarui status setiap kali tahap pekerjaan berubah. ScaffTag menyesuaikan status.

![Register scaffolding](img/spv-scaffolding.png)

### Mencatat insulasi

Buka **Insulation**, lalu pilih **Tambah Work Item**. Untuk pipa, diameter luar wajib diisi karena digunakan untuk menghitung luas permukaan.

![Register insulasi](img/spv-insulation.png)

### Mengajukan progress

1. Buka **Planning & Progress**, lalu pilih **Ajukan** pada Work Item.
2. Isi kuantitas periode ini dan tautan foto atau dokumen evidence.
3. Bila kuantitas melebihi kontrak, pilih klasifikasi overrun.
4. Pilih **Ajukan Progress**. Nilai masuk ke Pending sampai disetujui.

![Formulir pengajuan progress](img/spv-ajukan.png)

### Mencatat timesheet

Buka **Manpower**, tab **Timesheet & Rekap Manhour**. Pilih personel dan tanggal, lalu isi jam regular dan overtime. Total satu hari maksimal 24 jam.

![Timesheet](img/spv-timesheet.png)

### Mengajukan material dan menindaklanjuti temuan

- **Material.** Buka **Materials**, pilih **Ajukan Permintaan**, lalu isi material, Work Item, dan kuantitas. Stok baru berkurang setelah Warehouse mengeluarkan barang.
- **Punch List.** Pada temuan yang ditugaskan kepada Anda, pilih **Isi Rework**, tulis perbaikan yang dilakukan, lalu kirim untuk diverifikasi Inspector.

## Inspector

### Mencatat inspeksi

1. Buka **QA/QC**, lalu pilih **Tambah RFI / NCR**.
2. Isi referensi unit, tanggal, dan hasil pemeriksaan.
3. Perbarui kolom Result setelah inspeksi ulang.

Bila referensi adalah unit scaffold terdaftar, ScaffTag terkininya ikut tampil.

![Register QA/QC](img/qc-inspeksi.png)

### Mengelola Punch List

1. Buka **Punch List**, lalu pilih **Tambah Punch Item**.
2. Isi kategori, prioritas, PIC, dan tenggat. Kategori A menahan serah terima.
3. Setelah rework dikirim, pilih **Verifikasi**, kemudian tutup temuan atau kembalikan ke rework.

Temuan hanya dapat ditutup melalui verifikasi.

![Punch List](img/qc-punchlist.png)

## Warehouse

1. Buka **Materials**, bagian **Permintaan & Mutasi Gudang**.
2. Pilih **Issue** pada permintaan yang menunggu, periksa kuantitas, lalu simpan.
3. Gunakan **Return** saat material kembali ke gudang.
4. Pilih **Low Stock Saja** untuk melihat material di bawah batas minimum.

Issue tidak dapat melebihi stok tersedia, dan Return tidak dapat melebihi jumlah yang sedang dikeluarkan.

![Permintaan dan mutasi gudang](img/wh-mutasi.png)

## Management

Dashboard menampilkan seluruh proyek yang dapat Anda akses.

1. Bandingkan **Approved** dengan **Planned**. Variance negatif berarti proyek di belakang target.
2. Lihat **Pending Review** secara terpisah karena nilainya belum diverifikasi.
3. Pilih **Proyek aktif** untuk melihat satu proyek.

![Dashboard lintas proyek](img/mgt-dashboard.png)

Buka **Reports & Cost Recap** untuk laporan dan rekap biaya. Rekap biaya adalah estimasi operasional, bukan laporan akuntansi.

![Laporan untuk Management](img/mgt-reports.png)

## Kendala umum

| Kendala | Tindakan |
| --- | --- |
| Tidak dapat login setelah beberapa kali mencoba | Tunggu satu menit, lalu coba lagi. Bila tetap gagal, hubungi administrator. |
| Muncul "Akses modul ditolak" | Peran Anda tidak memiliki akses. Hubungi Project Manager bila memang diperlukan. |
| Muncul "Modul tidak aktif" | Project Manager mematikan modul tersebut pada proyek ini. |
| Tombol Ajukan tidak aktif | Work Item berstatus On Hold. Hubungi Project Control. |
| Progress tidak masuk ke realisasi | Pengajuan masih Pending atau dikembalikan. Periksa riwayat pengajuan. |
| Rekap biaya tertulis "Belum tersedia" | Tarif belum diisi pada konfigurasi proyek. |
