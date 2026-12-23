# Arsitektur ESTIMA

ESTIMA adalah satu aplikasi Next.js (App Router) dengan PostgreSQL. Tidak ada layanan backend terpisah.

Teknologi utama: TypeScript, React, Tailwind CSS, React Hook Form dan Zod, Drizzle ORM, Better Auth, ExcelJS, dan Playwright.

## Lapisan

```mermaid
flowchart TD
  A["app: halaman dan route handler"] --> F["features: tampilan, form, skema Zod, server action"]
  A --> S["server/services: otorisasi dan aturan bisnis"]
  F --> S
  S --> R["server/repositories: query dan transaksi"]
  S --> L["lib: perhitungan murni"]
  F --> L
  R --> D[("PostgreSQL")]
```

| Folder | Tanggung jawab | Batasan |
| --- | --- | --- |
| `src/app` | Routing, memuat data untuk halaman, dan unduhan berkas | Tidak menulis query |
| `src/features/<modul>` | Komponen, `schema.ts`, dan `actions.ts` | Mutasi hanya melalui service |
| `src/server/services` | Memeriksa akses, memvalidasi, dan menjalankan aturan bisnis | Selalu memanggil `requireProjectAccess` |
| `src/server/repositories` | Query Drizzle dan transaksi | Tidak menerima identitas pengguna dari klien |
| `src/lib` | Perhitungan tanpa I/O, misalnya progress, overrun, dan workbook | Tidak mengimpor modul lain saat runtime agar dapat diuji langsung dengan Node |
| `src/config/modules.ts` | Daftar modul dan peran yang boleh mengaksesnya | Sumber tunggal untuk sidebar dan pemeriksaan halaman |

## Alur mutasi

Contoh: Supervisor mengajukan progress.

1. Form memvalidasi masukan dengan skema Zod dari `features/progress/schema.ts`.
2. Server action meneruskan masukan ke `progress.service.ts`.
3. Service memeriksa keanggotaan proyek dan peran, lalu memvalidasi ulang dengan skema yang sama.
4. Repository menyimpan data dan memanggil `writeAuditEvent` dalam satu transaksi. Bila audit gagal, data ikut dibatalkan.
5. Action memuat ulang halaman terkait dengan `revalidatePath`.

## Hak akses

Akses diperiksa pada tiga tempat:

1. `requirePageSession()` menolak pengunjung tanpa session.
2. `getModuleDenial()` pada setiap halaman modul menolak peran di luar Matriks RACI serta modul yang dimatikan di konfigurasi proyek.
3. `requireProjectAccess(projectId, roles)` pada setiap service menolak pengguna di luar proyek atau peran yang tidak berhak.

Sidebar hanya kenyamanan tampilan, bukan pengaman. Halaman modul baru harus memanggil `getModuleDenial()`.

## Aturan yang harus dijaga

- **Progress.** Semua angka progress berasal dari `computeCanonicalProgress` di `src/lib/progress-engine.ts`. Approved dan Pending tidak pernah dijumlahkan sebagai satu angka. Pengajuan yang dikembalikan tidak dihitung.
- **Overrun.** Kuantitas di atas Contract Qty mengikuti `calculationRule` proyek, yaitu wajib diklasifikasi atau diblokir.
- **Stok.** Permintaan tidak mengubah saldo. Hanya Issue dan Return yang mengubahnya, dan saldo tidak boleh negatif.
- **Biaya.** Tarif kosong ditampilkan sebagai "Belum tersedia", bukan nol.
- **Audit.** Tabel `audit_logs` hanya bisa ditambah. Trigger basis data menolak perubahan dan penghapusan.
- **Siklus inspeksi.** Tidak boleh lebih panjang dari durasi proyek.
- **ScaffTag.** Label dan warna selalu berasal dari `SCAFFOLD_TAG_META` melalui `ScaffTagBadge`.

## Export Excel

`GET /api/reports/progress` dan `GET /api/excel/sample-workbook` memanggil `progress-report.service.ts`. Service memeriksa akses, menyusun workbook dari `src/lib`, dan mencatat setiap unduhan ke audit. Rumus dalam workbook tetap hidup sehingga dapat diperiksa penerima.

## Migrasi basis data

1. Ubah `src/server/db/schema.ts`.
2. Jalankan `npm run db:generate` dan tinjau SQL yang dihasilkan di `drizzle/`.
3. Jalankan `npm run db:migrate`.

Jangan mengubah migrasi yang sudah dijalankan pada basis data bersama. Nomor `0007` memang tidak ada.

## Di luar ruang lingkup

Akuntansi, penagihan, payroll, dan ERP penuh tidak termasuk. Modul Commercial, HSE, Daily Reports, dan Document Control hanya menampilkan penjelasan ruang lingkup.
