# ESTIMA

ESTIMA adalah aplikasi manajemen proyek terpadu untuk PT Estima Reka Sakti, kontraktor scaffolding dan insulasi industri. Aplikasi ini mencakup WBS, progress berbasis approval, scaffolding, insulasi, QA/QC, punch list, manpower, material, export Excel, serta dashboard dan laporan.

| Dokumen | Isi |
| --- | --- |
| [Arsitektur](docs/architecture.md) | Lapisan kode, alur data, dan aturan yang harus dijaga |
| [Autentikasi](docs/auth.md) | Login, session, rate limit, dan admin pertama |
| [User manual](docs/user-manual/README.md) | Panduan pemakaian per peran dengan tangkapan layar |
| [Black Box Testing](docs/testing/black-box-rencana.md) | Metode, temuan, dan hasil pengujian |
| [UAT](docs/testing/uat-skenario.md) dan [SUS](docs/testing/sus-panduan.md) | Bahan pengujian bersama pengguna |
| [ERD](docs/erd-estima-capstone.md) | Struktur basis data |
| [PRD](PRD_ESTIMA_Capstone_AsBuilt.md) | Kebutuhan dan ruang lingkup |

## Prasyarat

- Node.js 22 atau lebih baru dan npm
- PostgreSQL 16, atau Docker untuk menjalankannya melalui `compose.yaml`

## Menjalankan di komputer lokal

```bash
npm install
cp .env.example .env.local      # PowerShell: Copy-Item .env.example .env.local
npm run infra:up                # PostgreSQL dan MinIO melalui Docker
npm run db:migrate
npm run auth:create-admin
npm run db:seed                 # opsional, data demo
npm run dev
```

Buka http://localhost:3000/login.

### Environment

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Ya | Koneksi PostgreSQL |
| `DATABASE_URL_UNPOOLED` | Tidak | Koneksi langsung untuk seed bila `DATABASE_URL` memakai pooler |
| `BETTER_AUTH_URL` | Ya | Alamat aplikasi, misalnya `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | Ya | Nilai acak minimal 32 karakter |
| `S3_*` | Tidak | Object storage. Belum dipakai oleh modul mana pun |

Buat secret dengan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Jangan commit `.env.local`.

### Data demo

`npm run db:seed` membuat dua proyek (`PRJ-TEST-01` dan `PRJ-TEST-02`), satu akun untuk setiap peran, dan data semua modul. Kata sandi akun diminta saat perintah berjalan. Perintah ini aman diulang karena data yang sudah ada tidak diubah, dan menolak berjalan dengan `NODE_ENV=production`.

| Peran | Email |
| --- | --- |
| Management | `management@estima.test` |
| Project Manager | `manager@estima.test` |
| Project Control | `projectcontrol@estima.test` |
| Supervisor | `supervisor@estima.test` |
| Inspector | `inspector@estima.test` |
| Warehouse | `warehouse@estima.test` |
| Planner (peran lama) | `planner@estima.test` |
| Viewer (peran lama) | `viewer@estima.test` |

| Opsi | Fungsi |
| --- | --- |
| `ESTIMA_SEED_PASSWORD` | Mengisi kata sandi tanpa prompt (12 sampai 128 karakter) |
| `ESTIMA_SEED_PROJECT` | Hanya mengisi satu kode proyek |
| `npm run db:seed -- --dry-run` | Mencoba seluruh proses lalu membatalkannya |

Tanggal data demo mengikuti hari seed dijalankan. Untuk demo, gunakan basis data baru agar jadwal dan status overdue tetap masuk akal.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan |
| `npm run build`, `npm start` | Build dan server produksi |
| `npm run typecheck`, `npm run lint` | Pemeriksaan tipe dan gaya kode |
| `npm run db:generate` | Membuat migrasi dari perubahan `src/server/db/schema.ts` |
| `npm run db:migrate` | Menjalankan migrasi |
| `npm run db:studio` | Melihat isi basis data |

## Pengujian

Unit test tidak memerlukan basis data. Setiap kelompok memiliki perintah sendiri: `test:audit`, `test:project`, `test:progress`, `test:insulation`, `test:quality`, `test:punchlist`, `test:materials`, `test:reports`, `test:excel`, dan `test:dashboard`.

Tes browser memerlukan basis data yang sudah dimigrasi. `test:smoke` dan `test:blackbox` juga memerlukan data demo dan kata sandinya.

```bash
npm run test:auth
ESTIMA_SEED_PASSWORD=<kata sandi seed> npm run test:smoke
ESTIMA_SEED_PASSWORD=<kata sandi seed> npm run test:blackbox
```

Di PowerShell, isi dahulu dengan `$env:ESTIMA_SEED_PASSWORD="..."`.

- Browser bawaan adalah Microsoft Edge. Gunakan `PLAYWRIGHT_CHANNEL=chrome` untuk Google Chrome.
- `test:blackbox` membuat akun melalui administrator `admin@estima.test`. Sesuaikan dengan `ESTIMA_ADMIN_EMAIL` dan `ESTIMA_ADMIN_PASSWORD` bila berbeda.
- `test:blackbox` mengubah data. Jangan jalankan pada basis data yang dipakai bersama.

## Desain

Desain sistem ada di [DESIGN.md](DESIGN.md) dan [Figma APP UI UX](https://www.figma.com/design/4oFPFJCJ4i7F2KJjYjMT8u/APP-UI-UX?node-id=1-26).
