# Hasil Black Box Testing ESTIMA

Berkas ini dibuat oleh `scripts/blackbox-report.mjs`. Jangan diubah manual.

Waktu eksekusi: 23 Desember 2026 pukul 16.31 WIB

| Skenario | Lulus | Gagal | Tertunda |
| ---: | ---: | ---: | ---: |
| 71 | 69 | 0 | 2 |

## UC-01 Autentikasi pengguna

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-01-01 | Valid | Login dengan email dan password yang benar | Masuk ke Dashboard | Sesuai harapan | Lulus |
| BB-01-02 | Invalid | Login dengan password salah | Ditolak dengan pesan kesalahan tanpa menyebut field mana yang salah | Sesuai harapan | Lulus |
| BB-01-03 | Invalid | Login dengan field kosong | Pesan wajib isi muncul di kedua field | Sesuai harapan | Lulus |
| BB-01-04 | Boundary | Percobaan login melebihi 5 kali per menit dari satu alamat | Percobaan ke-6 ditolak sementara | Sesuai harapan | Lulus |
| BB-01-05 | Akses role | Membuka halaman workspace tanpa login | Diarahkan ke halaman login | Sesuai harapan | Lulus |

## UC-02 RBAC, akun, dan audit trail

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-02-01 | Valid | Administrator membuat akun staff baru | Akun tersimpan dan bisa langsung login | Sesuai harapan | Lulus |
| BB-02-02 | Boundary | Password akun baru 11 karakter (batas minimal 12) | Ditolak dengan pesan minimal 12 karakter | Sesuai harapan | Lulus |
| BB-02-03 | Invalid | Membuat akun dengan email yang sudah terdaftar | Ditolak, akun lama tidak berubah | Sesuai harapan | Lulus |
| BB-02-04 | Akses role | Setiap role mengetik URL modul di luar Matriks RACI | Halaman menolak akses untuk semua role | Sesuai harapan | Lulus |
| BB-02-05 | Valid | Project Manager membuka Audit Trail dan mengunduh CSV | Daftar event tampil dan CSV terunduh | Sesuai harapan | Lulus |
| BB-02-06 | Akses role | Mengunduh Audit Trail global sebagai bukan administrator | Ditolak dengan status 403 | Sesuai harapan | Lulus |

## UC-03 Master proyek

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-03-01 | Valid | Project Manager membuat proyek baru | Proyek tersimpan dan menjadi workspace aktif | Sesuai harapan | Lulus |
| BB-03-02 | Invalid | Tanggal selesai lebih awal dari tanggal mulai | Ditolak dengan pesan tanggal | Sesuai harapan | Lulus |
| BB-03-03 | Invalid | Kode proyek yang sudah dipakai | Ditolak dengan pesan kode sudah digunakan | Sesuai harapan | Lulus |
| BB-03-04 | Boundary | Kode proyek 1 karakter (batas minimal 2) | Ditolak dengan pesan minimal 2 karakter | Sesuai harapan | Lulus |
| BB-03-05 | Akses role | Role selain Project Manager membuka daftar proyek | Tombol buat dan edit proyek tidak tersedia | Sesuai harapan | Lulus |

## UC-04 Konfigurasi proyek

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-04-01 | Valid | Menyimpan siklus inspeksi yang sama dengan durasi proyek | Konfigurasi tersimpan | Sesuai harapan | Lulus |
| BB-04-02 | Boundary | Siklus inspeksi 1 hari lebih panjang dari durasi proyek | Tidak bisa disimpan dan pesan durasi tampil | Sesuai harapan | Lulus |
| BB-04-03 | Invalid | Memendekkan proyek sampai di bawah siklus inspeksi | Perubahan tanggal ditolak server | Sesuai harapan | Lulus |
| BB-04-04 | Valid | Menonaktifkan modul Punch List di konfigurasi proyek | Modul hilang dari sidebar proyek itu | Sesuai harapan | Lulus |
| BB-04-05 | Akses role | Project Control membuka konfigurasi proyek | Konfigurasi hanya bisa dibaca | Sesuai harapan | Lulus |

## UC-05 WBS dan Work Item

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-05-01 | Valid | Menambah node WBS dan sub-node | Node tersimpan di bawah induknya | Sesuai harapan | Lulus |
| BB-05-02 | Invalid | Kode WBS yang sudah ada di proyek | Ditolak dengan pesan kode sudah digunakan | Sesuai harapan | Lulus |
| BB-05-03 | Valid | Menambah Work Item kontrak | Work Item tersimpan | Sesuai harapan | Lulus |
| BB-05-04 | Boundary | Contract Qty bernilai 0 | Ditolak, Work Item tidak tersimpan | Sesuai harapan | Lulus |
| BB-05-05 | Invalid | Menghapus node yang masih punya sub-node atau Work Item | Penghapusan tidak tersedia | Sesuai harapan | Lulus |

## UC-06 Perencanaan aktivitas

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-06-01 | Valid | Menambah aktivitas rencana | Aktivitas tampil di master schedule | Sesuai harapan | Lulus |
| BB-06-02 | Invalid | Planned finish lebih awal dari planned start | Ditolak dengan pesan tanggal | Sesuai harapan | Lulus |

## UC-07 Pengajuan progress

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-07-01 | Valid | Supervisor mengajukan progress dengan evidence | Tercatat sebagai Pending, Approved tidak berubah | Sesuai harapan | Lulus |
| BB-07-02 | Boundary | Qty periode ini 0 | Ditolak dengan pesan harus lebih besar dari 0 | Sesuai harapan | Lulus |
| BB-07-03 | Invalid | Pengajuan tanpa tautan evidence | Ditolak sesuai calculation rule | Sesuai harapan | Lulus |
| BB-07-04 | Boundary | Qty tepat menghabiskan sisa Contract Qty, lalu 0,01 di atasnya | Tepat sisa diterima tanpa klasifikasi, di atasnya wajib klasifikasi overrun | Sesuai harapan | Lulus |
| BB-07-05 | Invalid | Work Item berstatus On Hold | Tombol Ajukan tidak aktif | Sesuai harapan | Lulus |

## UC-08 Review progress

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-08-01 | Valid | Project Control menyetujui pengajuan | Qty pindah dari Pending ke Approved Actual | Sesuai harapan | Lulus |
| BB-08-02 | Boundary | Mengembalikan pengajuan dengan catatan 2 lalu 3 karakter | 2 karakter tidak bisa dikirim, 3 karakter diterima | Sesuai harapan | Lulus |
| BB-08-03 | Akses role | Supervisor membuka antrian review | Antrian terlihat tanpa tombol keputusan | Sesuai harapan | Lulus |

## UC-09 Scaffolding

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-09-01 | Valid | Menambah scaffold 4 x 2 x 6 m dengan tanggal inspeksi terakhir | Volume 48 m³ dan inspeksi berikutnya 7 hari kemudian | Sesuai harapan | Lulus |
| BB-09-02 | Boundary | Panjang scaffold 0 m | Ditolak dengan pesan panjang harus > 0 | Sesuai harapan | Lulus |
| BB-09-03 | Invalid | Scaffold ID yang sudah terdaftar | Ditolak dengan pesan kode sudah digunakan | Sesuai harapan | Lulus |
| BB-09-04 | Valid | Mengubah lifecycle ke Ready for Use | ScaffTag otomatis menjadi GREEN | Sesuai harapan | Lulus |
| BB-09-05 | Akses role | Supervisor mencari tombol hapus scaffold | Hapus hanya tersedia untuk Project Manager | Sesuai harapan | Lulus |

## UC-10 Insulation

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-10-01 | Valid | Menambah item insulasi vessel | Item tampil di register | Sesuai harapan | Lulus |
| BB-10-02 | Invalid | Kategori pipa tanpa diameter luar | Ditolak dengan pesan OD pipa wajib | Sesuai harapan | Lulus |
| BB-10-03 | Boundary | Ketebalan 1001 mm lalu 1000 mm (batas maksimal 1000) | 1001 ditolak, 1000 diterima | Sesuai harapan | Lulus |

## UC-11 QA/QC

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-11-01 | Valid | Inspector mencatat RFI untuk scaffold | RFI tampil dengan ScaffTag unit yang dirujuk | Sesuai harapan | Lulus |
| BB-11-02 | Boundary | Judul inspeksi 2 karakter (batas minimal 3) | Ditolak dengan pesan minimal 3 karakter | Sesuai harapan | Lulus |
| BB-11-03 | Valid | Mengubah hasil inspeksi Pending menjadi Passed | Hasil tersimpan setelah halaman dimuat ulang | Sesuai harapan | Lulus |

## UC-12 Punch List

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-12-01 | Valid | Temuan dicatat Inspector, dikerjakan Supervisor, diverifikasi Inspector | Status akhir Closed setelah verifikasi | Sesuai harapan | Lulus |
| BB-12-02 | Boundary | Deskripsi temuan 4 karakter (batas minimal 5) | Ditolak dengan pesan minimal 5 karakter | Sesuai harapan | Lulus |
| BB-12-03 | Invalid | Menutup temuan langsung dari pilihan status | Pilihan Closed tidak tersedia tanpa verifikasi | Sesuai harapan | Lulus |
| BB-12-04 | Akses role | Supervisor membuka Punch List | Tidak ada tombol tambah maupun verifikasi | Sesuai harapan | Lulus |

## UC-13 Manpower

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-13-01 | Valid | Mendaftarkan personel baru | Personel tampil di register | Sesuai harapan | Lulus |
| BB-13-02 | Boundary | Timesheet total 24,5 jam lalu tepat 24 jam sehari | 24,5 jam tidak bisa disimpan, 24 jam tersimpan | Sesuai harapan | Lulus |
| BB-13-03 | Invalid | Timesheet 0 jam | Tidak bisa disimpan | Sesuai harapan | Lulus |

## UC-14 Material dan mutasi gudang

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-14-01 | Valid | Supervisor mengajukan permintaan material | Permintaan tercatat, saldo stok tidak berubah | Sesuai harapan | Lulus |
| BB-14-02 | Boundary | Issue 1 unit di atas saldo lalu tepat sebesar saldo | Melebihi saldo ditolak, tepat saldo diterima dan stok menjadi 0 | Sesuai harapan | Lulus |
| BB-14-03 | Invalid | Return melebihi qty issued aktif | Ditolak | Sesuai harapan | Lulus |
| BB-14-04 | Akses role | Warehouse mengelola register stok material | Warehouse bisa menambah material | Sesuai harapan | Lulus |
| BB-14-05 | Akses role | Supervisor membuka mutasi gudang | Tidak ada tombol Issue dan Return | Sesuai harapan | Lulus |

## UC-15 Import Excel

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-15-01 | Valid | Import workbook 5 tahap sampai commit | Progress masuk berstatus Diajukan | Belum dapat diuji | Tertunda |
| BB-15-02 | Invalid | Import berisi Work Item yang tidak dikenal | Baris ditandai Invalid dan commit ditahan | Belum dapat diuji | Tertunda |

## UC-16 Export Excel

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-16-01 | Valid | Mengunduh keempat template laporan progress | Setiap file .xlsx terunduh dan tercatat di riwayat export | Sesuai harapan | Lulus |
| BB-16-02 | Valid | Mengunduh contoh workbook import dari tombol halaman | File berisi kode proyek aktif terunduh | Sesuai harapan | Lulus |
| BB-16-03 | Invalid | Meminta template yang tidak dikenal | Ditolak dengan status 400 | Sesuai harapan | Lulus |
| BB-16-04 | Akses role | Supervisor memanggil URL export langsung | Ditolak dengan status 403 | Sesuai harapan | Lulus |

## UC-17 Dashboard

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-17-01 | Valid | Membuka Dashboard proyek aktif | Approved Actual vs Planned dan Pending Review tampil terpisah | Sesuai harapan | Lulus |
| BB-17-02 | Akses role | Management membuka Dashboard | Ringkasan lintas proyek tampil untuk kedua proyek | Sesuai harapan | Lulus |
| BB-17-03 | Invalid | Mencari data yang tidak ada di Semua Modul | Pesan tidak ditemukan, halaman tidak error | Sesuai harapan | Lulus |

## UC-18 Reports dan rekap biaya

| ID | Jenis | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| --- | --- | --- | --- | --- | --- |
| BB-18-01 | Valid | Membuka rekap biaya proyek dengan tarif terisi | Biaya manpower dan material tampil dalam Rupiah | Sesuai harapan | Lulus |
| BB-18-02 | Boundary | Membuka rekap biaya proyek yang tarifnya kosong | Tertulis Belum tersedia, bukan Rp0 | Sesuai harapan | Lulus |
| BB-18-03 | Valid | Mengunduh Scaffold Register Report | CSV terunduh dengan ScaffTag yang sama seperti di layar | Sesuai harapan | Lulus |
