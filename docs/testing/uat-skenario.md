# Skenario User Acceptance Testing

Dokumen ini memuat skenario yang sama dengan [formulir cetak](uat-formulir.docx). Pengujian harus dilaksanakan oleh perwakilan PT Estima Reka Sakti. **Belum ada hasil yang dicatat.**

## Persiapan

1. Jalankan migrasi dan `npm run db:seed` pada basis data khusus UAT.
2. Siapkan satu akun untuk setiap peserta sesuai perannya.
3. Cetak formulir atau bagikan dalam bentuk berkas.
4. Setelah pengujian, pindai formulir yang telah ditandatangani dan catat setiap penolakan sebagai Bug di Jira.

Skenario import Excel (UC-15) ditambahkan setelah SCRUM-71 sampai SCRUM-74 tergabung.

## Project Manager

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-01 | UC-03 | Membuat proyek baru lengkap dengan klien, lokasi, dan tanggal pelaksanaan | Buka Projects & Config, pilih Tambah Proyek, isi formulir, lalu simpan. | Proyek tersimpan dan menjadi proyek aktif. |
| UAT-02 | UC-04 | Mengatur konfigurasi proyek | Buka Detail proyek, ubah siklus inspeksi, basis bobot, dan tarif, lalu simpan. | Konfigurasi tersimpan. Siklus yang melebihi durasi proyek ditolak. |
| UAT-03 | UC-04 | Menambahkan anggota tim dan menentukan perannya | Buka Detail proyek, pilih pengguna dan peran, lalu tambahkan. | Anggota dapat membuka proyek sesuai perannya. |
| UAT-04 | UC-02 | Memeriksa riwayat perubahan data | Buka Administration, pilih Audit Trail, cari satu aksi, lalu buka rinciannya. | Pelaku, waktu, serta nilai sebelum dan sesudah perubahan tampil. |

## Project Control

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-05 | UC-05 | Menyusun WBS dan Work Item | Buka WBS & Work Items, tambahkan satu node dan satu Work Item. | Data tersimpan sesuai hierarki proyek. |
| UAT-06 | UC-08 | Menyetujui satu pengajuan progress | Buka Planning & Progress, periksa evidence, lalu pilih Setujui. | Kuantitas berpindah dari Pending ke Approved. |
| UAT-07 | UC-08 | Mengembalikan satu pengajuan progress | Pilih Kembalikan, isi alasan, lalu kirim. | Pengajuan kembali ke Supervisor beserta alasannya dan tidak dihitung sebagai Approved. |
| UAT-08 | UC-16 | Mengekspor laporan progress mingguan | Buka Excel Integration, pilih Export, tentukan templat dan minggu, lalu unduh. | Berkas .xlsx terbuka, Approved dan Pending terpisah, serta sesuai kebutuhan klien. |
| UAT-09 | UC-18 | Meninjau laporan proyek | Buka Reports, periksa ringkasan, lalu unduh satu laporan. | Angka pada laporan sama dengan angka pada modul asal. |

## Supervisor

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-10 | UC-09 | Mencatat unit scaffold baru | Buka Scaffolding, tambahkan unit beserta dimensi dan tanggal inspeksi. | Volume dan tanggal inspeksi berikutnya terisi otomatis. |
| UAT-11 | UC-10 | Mencatat pekerjaan insulasi | Buka Insulation, tambahkan satu item pipa atau vessel. | Item tersimpan beserta luas permukaannya. |
| UAT-12 | UC-07 | Mengajukan progress harian | Buka Planning & Progress, pilih Ajukan, isi kuantitas dan tautan evidence. | Pengajuan berstatus menunggu review. |
| UAT-13 | UC-13 | Mencatat timesheet personel | Buka Manpower, pilih Timesheet, isi jam regular dan overtime. | Total manhour personel bertambah. |
| UAT-14 | UC-14 | Mengajukan permintaan material | Buka Materials, pilih Ajukan Permintaan, lalu isi kuantitas. | Permintaan tercatat dan stok belum berubah. |
| UAT-15 | UC-12 | Menindaklanjuti temuan Punch List | Buka Punch List, pilih Isi Rework, lalu tulis tindakan perbaikan. | Temuan masuk ke antrean verifikasi Inspector. |

## Inspector (QA/QC)

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-16 | UC-11 | Mencatat hasil inspeksi (RFI) | Buka QA/QC, tambahkan RFI untuk satu unit, lalu tetapkan hasilnya. | Hasil tersimpan dan ScaffTag unit yang dirujuk terlihat. |
| UAT-17 | UC-12 | Mencatat temuan baru | Buka Punch List, tambahkan temuan beserta kategori, PIC, dan tenggat. | Temuan tampil dalam daftar dengan tenggat yang benar. |
| UAT-18 | UC-12 | Memverifikasi dan menutup temuan | Pilih Verifikasi pada temuan yang selesai dikerjakan, lalu tutup. | Temuan berstatus Closed beserta nama verifikator. |
| UAT-19 | UC-09 | Memperbarui status scaffold setelah inspeksi | Ubah status unit menjadi Ready for Use. | ScaffTag berubah menjadi Green. |

## Warehouse

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-20 | UC-14 | Mengeluarkan material dari permintaan | Buka Materials, pilih Issue pada permintaan yang menunggu. | Stok tersedia berkurang sesuai kuantitas. |
| UAT-21 | UC-14 | Menerima pengembalian material | Pilih Return, isi material dan kuantitas. | Stok tersedia bertambah sesuai kuantitas. |
| UAT-22 | UC-14 | Memantau stok minimum | Pilih Low Stock Saja. | Material di bawah batas minimum tampil dengan peringatan. |

## Management

| ID | Use case | Skenario | Langkah | Hasil yang diharapkan |
| --- | --- | --- | --- | --- |
| UAT-23 | UC-17 | Memantau seluruh proyek | Buka Dashboard dan bandingkan Approved dengan Planned pada setiap proyek. | Kondisi setiap proyek dapat dipahami tanpa penjelasan tambahan. |
| UAT-24 | UC-17 | Membedakan data terverifikasi dan data menunggu | Bandingkan Approved Actual dengan Pending Review. | Kedua angka terpisah dan tidak membingungkan. |
| UAT-25 | UC-18 | Meninjau rekap biaya | Buka Reports, lalu periksa rekap biaya manpower dan material. | Biaya tampil, atau tertulis Belum tersedia bila tarif belum diisi. |
