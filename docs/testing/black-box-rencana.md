# Rencana dan Temuan Black Box Testing

## Metode

Pengujian dilakukan melalui antarmuka pengguna tanpa memperhatikan kode program. Setiap use case UC-01 sampai UC-18 diuji dengan empat jenis skenario:

| Jenis | Tujuan |
| --- | --- |
| Valid | Fungsi berjalan dengan masukan yang benar |
| Invalid | Sistem menolak masukan yang salah dan memberi pesan yang jelas |
| Boundary | Perilaku tepat di batas nilai dan satu langkah di luarnya |
| Akses role | Setiap peran hanya dapat melakukan tindakan yang diizinkan Matriks RACI |

Skenario ditulis sebagai tes Playwright di `tests/blackbox/`, sehingga dapat dijalankan ulang setelah setiap perubahan. Data uji berasal dari `npm run db:seed` pada basis data kosong.

```bash
npm run db:seed
ESTIMA_SEED_PASSWORD=<kata sandi seed> npm run test:blackbox
```

Tes membuat dan mengubah data. Jalankan hanya pada basis data pengembangan.

## Temuan

| Bug | Skenario | Prioritas | Temuan | Status |
| --- | --- | --- | --- | --- |
| SCRUM-87 | BB-02-04 | High | Peran tanpa akses dapat membuka modul melalui URL | Diperbaiki, lulus uji ulang |
| SCRUM-88 | BB-14-04 | High | Warehouse dan Project Control tidak dapat menyimpan register material | Diperbaiki, lulus uji ulang |
| SCRUM-89 | BB-06-02 | Medium | Planned finish dapat diisi sebelum planned start | Diperbaiki, lulus uji ulang |
| SCRUM-90 | BB-04-04 | Medium | Menonaktifkan modul tidak berpengaruh ke navigasi | Diperbaiki, lulus uji ulang |

SCRUM-87 ditemukan saat pemeriksaan akses awal. Tiga temuan lain berasal dari putaran pertama suite. Pada putaran itu 7 skenario gagal: 3 karena bug di atas dan 4 karena kesalahan pada skrip uji (pemilihan tombol dan pergantian proyek), yang sudah dikoreksi. Hasil putaran terakhir ada di [black-box-hasil.md](black-box-hasil.md).

## Keterbatasan

- UC-15 (Import Excel 5 tahap) belum diuji karena fiturnya (SCRUM-71 sampai SCRUM-74) belum tergabung. Skenario BB-15-01 dan BB-15-02 ditandai tertunda dan harus dilengkapi setelah penggabungan.
- Pengujian dijalankan pada Google Chrome versi desktop. Peramban lain belum diuji.
