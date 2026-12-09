# Product Requirements Document (PRD) — ESTIMA Project Management System (As-Built Capstone Phase 1)

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | ESTIMA Project Management System |
| **Organisasi / Studi Kasus** | PT Estima Reka Sakti (Industrial Scaffolding, Thermal Insulation & Plant Maintenance) |
| **Versi Dokumen** | v2.0 — As-Built & Jira Backlog Edition (Selaras Proposal Capstone) |
| **Tanggal** | Desember 2026 |
| **Metodologi** | Scrum (8 Sprint Iteratif) |
| **Arsitektur** | Next.js 16 (App Router, Full-Stack Modular Monolith), TypeScript, Tailwind CSS v4, Drizzle ORM, PostgreSQL (Neon), Better Auth, SheetJS (`xlsx`) |
| **Tujuan Dokumen** | Menjadi acuan fungsional sistem yang telah dibangun sekaligus sumber langsung pembuatan **Epic, Story, Task, Acceptance Criteria, dan 8 Sprint Backlog di Jira**. |

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**ESTIMA** adalah sistem informasi manajemen proyek berbasis web yang mengintegrasikan fungsi **Project Control** dan **Field Operation** PT Estima Reka Sakti dalam satu basis data PostgreSQL terpusat.

### Permasalahan yang Diselesaikan
- Data proyek sebelumnya tersebar pada workbook Excel lokal, chat, dan dokumen terpisah sehingga rawan duplikasi, kesalahan formula, perbedaan versi, serta keterlambatan visibilitas progress.
- Setiap proyek/client memiliki struktur kolom Excel dan aturan perhitungan progress yang berbeda, sehingga sistem harus memisahkan **mapping spreadsheet** dari **calculation rule**.

### Tujuan Utama Fase Capstone
1. Membangun aplikasi web manajemen proyek terpusat dengan **RBAC 7 peran (Matriks RACI)**, **isolasi proyek**, dan **audit trail permanen (immutable)**.
2. Menyediakan struktur **WBS & Work Items**, pencatatan **progress & evidence lapangan** (*Scaffolding* & *Insulation*), alur **review/persetujuan progress**, **inspeksi QA/QC & Punch List**, serta pencatatan ringkas **Manpower & Material**.
3. Mengimplementasikan **integrasi Excel terkontrol 5 tahap berbasis Configurable Mapping Profile** (upload, staging, validasi, preview, commit atomik) serta **ekspor laporan Excel (`.xlsx`) & PDF** sesuai kebutuhan client.
4. Menyediakan **Dashboard Monitoring Real-Time** (*Approved Actual* terpisah dari *Pending Review*) dan **Rekapitulasi Ringkas Biaya Sumber Daya**.

---

## 2. Pembagian Ruang Lingkup (Primer, Sekunder, dan Batasan Fase 1)

### 2.1 Kebutuhan & Fitur Primer (Inti Capstone — Sudah Diimplementasikan)
| Kode Proses | Modul / Fitur | Route Web | Use Case |
| :--- | :--- | :--- | :--- |
| **UC-P1** | Autentikasi Sesi, RBAC 7 Peran RACI & Audit Trail Immutable | `/login`, `/administration` | `UC-01`, `UC-02` |
| **UC-P2** | Master Proyek, Penugasan Anggota, Konfigurasi Inti & Calculation Rule | `/projects`, `/projects/[projectKey]` | `UC-03`, `UC-04` |
| **UC-P2** | Work Breakdown Structure (WBS) & Work Items (Contract Qty, UOM, WF) | `/wbs` | `UC-05` |
| **UC-P2 / P4** | Master Schedule, Pencatatan Progress & Evidence, Review/Approval | `/planning` | `UC-06`, `UC-07`, `UC-08` |
| **UC-P3** | Pelacakan Lapangan Scaffolding (ScaffTag, Dimensi m³, Lifecycle) | `/scaffolding` | `UC-09` |
| **UC-P3** | Pelacakan Lapangan Insulation (Spesifikasi Termal, Cladding, Stage) | `/insulation` | `UC-10` |
| **UC-P5** | Inspeksi QA/QC (RFI, NCR, Pass Rate) & Tindak Lanjut Punch List | `/quality`, `/punchlist` | `UC-11`, `UC-12` |
| **UC-P6** | Pencatatan Ringkas Manpower (Personel, Crew, Manhour) | `/manpower` | `UC-13` |
| **UC-P6** | Pencatatan Material & Mutasi Gudang (Request / Issue / Return) | `/materials` | `UC-14` |
| **UC-P7** | Integrasi Excel 5 Tahap (Configurable Mapping) & Export `.xlsx` | `/excel-integration` | `UC-15`, `UC-16` |
| **UC-P8** | Dashboard Monitoring Real-Time & Rekap Ringkas Biaya Sumber Daya | `/dashboard`, `/reports` | `UC-17`, `UC-18` |

### 2.2 Fitur Sekunder / Pendukung (Sudah Diimplementasikan)
- **Audit Detail Diff Inspector**: Modal baca-saja menampilkan perbandingan *Before → After*, snapshot terstruktur, *Raw JSON collapsible*, serta ekspor CSV audit log.
- **Generator Contoh Workbook `.xlsx`**: Pengunduhan template Excel otomatis berisi Work Item proyek aktif agar proses uji import 5 tahap dapat dijalankan langsung.
- **Project Switcher (HttpOnly Cookie)**: Perpindahan konteks proyek aktif di top bar yang otomatis mengisolasi data seluruh modul.
- **Automated Unit Tests**: Pengujian helper *Audit Diff* (`npm run test:audit`) dan *Canonical Progress Engine* (`npm run test:progress`).

### 2.3 Di Luar Ruang Lingkup Fase Capstone (Ditunda ke Fase Lanjutan — Subbab 3.4)
- Modul **HSE mendalam**, **Commercial / Billing / Variation Order penuh**, **Document Control terpisah**, **Daily Reports terpisah**, dan **Client Portal**.
- Integrasi langsung ERP, SAP, Primavera P6, accounting, sistem HRIS, maupun no-code workflow builder penuh.
- *(URL lama `/hse`, `/commercial`, `/documents`, `/daily-reports` tetap dilindungi dan menampilkan halaman informasi Batasan Fase Capstone agar tidak terjadi broken link.)*

---

## 3. Peran Pengguna & Matriks Hak Akses (7 Role Baseline RACI)

| Role Sistem / Proyek | Kode | Tanggung Jawab Utama dalam Sistem |
| :--- | :--- | :--- |
| **System Administrator** | `admin` | Membuat akun staff internal, menetapkan peran sistem, memantau seluruh Audit Trail. |
| **Management** | `management` | Memantau Dashboard lintas proyek dan meninjau Laporan & Rekap Biaya (read-only). |
| **Project Manager** | `manager` | Mengelola master proyek, anggota tim, konfigurasi & calculation rule, approval progress, dan penutupan register. |
| **Project Control** | `project_control` | Menyusun WBS/Work Items, target rencana, konfigurasi mapping Excel, menjalankan import/export Excel, review progress, dan menyusun rekap laporan. |
| **Supervisor** | `supervisor` | Mencatat pekerjaan lapangan Scaffolding & Insulation, mengajukan progress & evidence, mencatat manpower/timesheet, menindaklanjuti rework punch list, dan mengajukan permintaan material. |
| **Inspector (QA/QC)** | `inspector` | Melakukan inspeksi kualitas (RFI/NCR), mencatat temuan Punch List, melakukan re-inspeksi, dan memutuskan penutupan temuan. |
| **Warehouse** | `warehouse` | Mengelola stok material proyek serta mencatat transaksi gudang *Issue* dan *Return* tervalidasi saldo. |

---

## 4. Spesifikasi Fungsional Rinci (As-Built)

### 4.1 Autentikasi, App Shell & Isolasi Proyek (`UC-01`, `UC-02`)
- Login email & password melalui **Better Auth** dengan pendaftaran publik dinonaktifkan (akun hanya dibuat oleh Admin).
- Proteksi server-side di setiap halaman workspace (`requirePageSession()`) dan setiap mutasi (`requireProjectAccess(projectId, allowedRoles)`).
- App Shell responsif: persistent collapsible desktop sidebar, mobile slide-over drawer, top bar dengan Project Switcher, badge status proyek, breadcrumb modul, dan tombol Sign Out.

### 4.2 Master Proyek, Keanggotaan & Konfigurasi Inti (`UC-03`, `UC-04`)
- CRUD proyek (`code` unik, `name`, `client`, `location`, `startDate`, `endDate`, `status`).
- Halaman Detail Proyek dapat diakses via UUID atau Project Code (`/projects/[projectKey]`).
- Konfigurasi proyek disimpan terstruktur pada `projects.configuration` (JSONB) dan dipisahkan menjadi 3 kelompok:
  1. **Parameter Operasional & Aktivasi Modul Inti**: template proyek, satuan default (`m2`/`m3`/`m`), siklus inspeksi scaffold (hari), toggle 9 modul inti.
  2. **Calculation Rule Progress** *(terpisah dari Excel mapping)*: basis bobot (`weight_factor` / `contract_qty`), kebijakan overrun (`warn_and_classify` / `block_overrun`), pemegang keputusan approval (`project_control` / `manager`), kewajiban tautan evidence.
  3. **Basis Tarif Rekap Biaya (Opsional)**: tarif manpower per jam (IDR) dan valuasi material default per unit (IDR); jika dikosongkan (`null`), sistem menandai *Belum tersedia* dan tidak mengasumsikan nol.

### 4.3 Immutable Audit Trail Foundation (`SCRUM-13`)
- Tabel `audit_logs` bersifat **append-only** (tidak memiliki endpoint/action/UI edit maupun hapus).
- Helper transaksional reusable `writeAuditEvent(tx, ...)` dan `computeAuditDiff(before, after)` mencatat *actor*, *timestamp (UTC)*, *project*, *action*, *entityType*, *entityId*, *summary*, serta snapshot *before/after* dalam 1 transaksi DB yang sama dengan mutasi domain.
- Tersedia pada `/administration` (tab Audit Trail dengan filter entitas, pencarian, Export CSV, dan modal Diff) serta kartu *Riwayat Audit Proyek* di `/projects/[projectKey]`.

### 4.4 WBS, Work Items & Canonical Progress Engine (`UC-05`, `UC-06`, `UC-07`, `UC-08`)
- **WBS & Work Items (`/wbs`)**: Pembuatan node hierarkis (`area` / `work_package` / `discipline`) dengan validasi induk dalam proyek yang sama & pencegahan penghapusan node yang masih memiliki anak/item; pencatatan Work Item (`itemCode`, `equipmentOrTag`, `description`, `discipline`, `uom`, `contractQty`, `weightFactor`, `plannedQtyToDate`).
- **Canonical Progress Engine (`src/lib/progress-engine.ts`)**: Menghitung `previousCumulativeApproved`, `thisPeriodApproved`, `cumulativeApproved`, `pendingQty`, `approvedProgressPercent`, `plannedPercent`, `weightedApprovedContribution`, `variancePercent`, dan flag `isOverrun`.
- **Approval Workflow (`/planning`)**:
  - Supervisor/PC mengajukan entri progress (`qtyThisPeriod`, `periodLabel`, `entryDate`, `evidenceUrl`, `remarks`, `overrunClassification`) → tersimpan berstatus **`submitted` (Diajukan)**.
  - Jika proyeksi kumulatif melebihi `contractQty`, sistem memicu **Warning Overrun** dan mewajibkan pemilihan klasifikasi (*Revised Quantity, Variation, Approved Overrun, Measurement Adjustment, Correction*) atau memblokir sesuai `calculationRule`.
  - PC/PM melakukan keputusan pada antrian review: **Disetujui (`approved`)** → otomatis masuk ke *Approved Actual*, atau **Dikembalikan (`returned`)** → wajib mengisi catatan perbaikan (`reviewNotes` minimal 3 karakter).

### 4.5 Integrasi Excel Terkontrol 5 Tahap & Export Client (`UC-15`, `UC-16`)
- **Import Profile (`/excel-integration` Tab Profiles)**: Menyimpan `name`, `version`, `sheetName`, `headerRow`, `dataStartRow`, `dateFormat`, dan `columnMapping` (`workItemCode`, `equipmentOrTag`, `description`, `contractQty`, `qtyDone`, `uom`, `date`, `remarks`), termasuk preset referensi *Project Shell*.
- **Alur Import 5 Tahap (`/excel-integration` Tab Import)**:
  1. *Upload & Profile*: Baca file `.xlsx`/`.xls`/`.csv` tanpa eksekusi macro & hitung checksum **SHA-256**.
  2. *Mapping & Staging*: Petakan kolom secara dinamis ke canonical preview di staging (data produksi belum berubah).
  3. *Validasi*: Pisahkan **Invalid** (Work Item tidak ditemukan, qty ≤ 0/NaN, duplikat baris, field wajib kosong) vs **Warning** (qty melampaui Contract Qty atau mismatch UOM).
  4. *Preview & Konfirmasi*: Commit ditahan jika masih ada baris invalid (kebijakan atomik, tanpa commit parsial) atau warning overrun belum diklasifikasi.
  5. *Commit Atomik & Audit*: Simpan batch ke `excel_import_batches` + entri `progress_entries` berstatus **`submitted`** (tidak otomatis *approved*) + catat event `excel_import.committed` ke `audit_logs`.
- **Export Terkontrol (`/excel-integration` Tab Export)**: Menghasilkan file `.xlsx` nyata (*Weekly/Monthly Quantity Progress*, *Weighted Progress*, dan *Full Multi-Sheet Workbook*) yang memisahkan kolom *Approved* vs *Pending* dan mencatat audit ekspor.

### 4.6 Field Operations: Scaffolding & Insulation (`UC-09`, `UC-10`)
- **Scaffolding (`/scaffolding`)**: Register unit scaffold, kalkulasi volume otomatis ($L \times W \times H\ \text{m}^3$), ScaffTag (`green`, `yellow`, `red`, `none`), 10-stage lifecycle (`requested` s.d. `closed`), dan jadwal inspeksi.
- **Insulation (`/insulation`)**: Register item insulasi (*Hot, Cold, Cryogenic, Acoustic, Personnel Protection*), spesifikasi material, ketebalan (mm), tipe cladding, quantity & satuan, serta 8-stage progress tracker (`not_started` s.d. `completed`).

### 4.7 Pengendalian Mutu: QA/QC & Punch List (`UC-11`, `UC-12`)
- **QA/QC (`/quality`)**: Register Inspection Request (RFI) & NCR per disiplin, hasil pemeriksaan (`pending`, `passed`, `conditional`, `failed`, `re_inspection`), persentase pass rate, dan status Client Approval.
- **Punch List (`/punchlist`)**: Register temuan kategori A/B/C, prioritas, PIC, due date + deteksi overdue, catatan rework, hingga alur verifikasi & closure.

### 4.8 Sumber Daya Ringkas: Manpower & Material (`UC-13`, `UC-14`)
- **Manpower (`/manpower`)**: Register personel proyek, jabatan, trade, crew, sertifikasi & deteksi expired, serta rekap manhour regular & overtime *(tanpa modul penggajian/HRIS)*.
- **Materials (`/materials`)**: Register stok material (`available`, `reserved`, `issued`, `minStock` + Low Stock Alert) dilengkapi panel **Permintaan & Mutasi Gudang (`material_transactions`)**:
  - **Request**: Mencatat kebutuhan tertaut Work Item **tanpa mengubah saldo stok**.
  - **Issue**: Mengurangi `stock_available` & menambah `stock_issued` (menolak jika melebihi saldo tersedia).
  - **Return**: Mengembalikan ke `stock_available` & mengurangi `stock_issued` (menolak jika melebihi qty issued aktif).

### 4.9 Dashboard Monitoring & Reports / Rekap Biaya (`UC-17`, `UC-18`)
- **Dashboard (`/dashboard`)**: KPI read-only menampilkan Proyek Aktif, **Approved Actual vs Planned** (terpisah tegas dari **Pending Review**), Manhour & POB, serta Pending Inspeksi & Punch List.
- **Reports & Cost Recap (`/reports`)**: Executive Snapshot, **Rekapitulasi Ringkas Biaya Manpower & Material** (baca-saja, non-accounting, menandai *Belum tersedia* jika tarif belum diisi), cetak PDF (`window.print()`), dan ekspor CSV/Excel.

---

## 5. Rencana Backlog Jira — 8 Sprint Roadmap (Siap Input ke Jira)

Struktur berikut dirancang agar **langsung dapat disalin menjadi Epic & Backlog 8 Sprint di Jira** (memenuhi target minimal 8 sprint dari bimbingan):

### Daftar Epic Jira
- **EPIC-1**: Foundation, Auth RBAC & App Shell
- **EPIC-2**: Project Master, Configuration & Audit Trail
- **EPIC-3**: WBS, Canonical Progress Engine & Approval Workflow
- **EPIC-4**: Field Operations (Scaffolding & Insulation)
- **EPIC-5**: Quality Control (QA/QC & Punch List)
- **EPIC-6**: Resources (Manpower, Material Mutations & Cost Recap)
- **EPIC-7**: Controlled Excel Integration (5-Stage Import & Export)
- **EPIC-8**: Capstone Alignment, Refinement & Evaluation (Black Box, UAT, SUS)

### Breakdown 8 Sprint Backlog

| Sprint | Fokus Sprint | ID / Rekomendasi Tiket Jira | Ringkasan Task & Acceptance Criteria Utama | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Sprint 1** | Fondasi, Auth & App Shell | `SCRUM-9` (RBAC Foundation)<br>`SCRUM-10` (App Shell & Navigation) | Login Better Auth tanpa public signup; isolasi proyek via `requireProjectAccess`; sidebar responsif, Project Switcher cookie, top bar & breadcrumb. | **Done** |
| **Sprint 2** | Project Master, Config & Audit Trail | `SCRUM-11` (Project Master CRUD & Config)<br>`SCRUM-13` (Audit Trail Foundation) | CRUD proyek + periode `start/end`; detail via `/projects/[projectKey]`; `audit_logs` append-only, reusable `writeAuditEvent`, diff *Before → After* read-only + unit test `test:audit`. | **Done** |
| **Sprint 3** | Field Operations: Scaffolding & Insulation | `SCRUM-16` (Scaffolding & Insulation Modules) | Register Scaffolding (volume m³, ScaffTag, 10 stages) & Insulation (5 tipe termal, spesifikasi cladding/thickness, 8 stages) terhubung ke Neon Postgres + audit log. | **Done** |
| **Sprint 4** | Quality Control & Punch List | `SCRUM-18` (QA/QC & Punch List + Admin) | Register RFI/NCR, pass rate & Client Approval (`/quality`); Punch List Cat A/B/C, PIC, overdue detection, rework & closure (`/punchlist`); manajemen user & role (`/administration`). | **Done** |
| **Sprint 5** | Resources: Manpower & Material Mutations | `SCRUM-17` (Manpower & Materials Base)<br>`SCRUM-22` (Material Request/Issue/Return & Cost Recap) | Manpower personel, sertifikasi & manhour; Material stock + transaksi `request` (saldo tetap) vs `issue`/`return` atomik anti-negatif; Rekap Biaya Sumber Daya read-only di `/reports`. | **In Review** |
| **Sprint 6** | WBS, Canonical Progress & Approval | `SCRUM-12` (WBS & Work Item Structure)<br>`SCRUM-14` (Canonical Progress Model & Approval) | Hierarki `wbs_nodes` + `work_items` (Contract Qty, UOM, WF); `progress-engine.ts` + unit test `test:progress`; input progress + evidence + warning/klasifikasi overrun; antrian approval `Disetujui`/`Dikembalikan` terpisah di Dashboard. | **In Review** |
| **Sprint 7** | Integrasi Excel Terkontrol & Scope Alignment | `SCRUM-20` (Capstone Scope & 7 RACI Roles Alignment)<br>`SCRUM-21` (5-Stage Configurable Excel Import & `.xlsx` Export) | Perampingan menu sesuai Subbab 3.4; 7 role RACI + pemisahan Calculation Rule; Import Profile (preset *Project Shell*), 5-stage wizard + SHA-256 checksum & commit atomik; Export multi-sheet `.xlsx` + audit. | **In Review** |
| **Sprint 8** | Polishing Notulensi, Seed Data & Pengujian (UAT/SUS) | `SCRUM-15` (Seed Data, Smoke Tests & Setup Docs)<br>`SCRUM-23` (Refinement Notulensi Bimbingan 30/11)<br>`SCRUM-24` (Black Box Testing, UAT & SUS Evaluation) | Ringkas Dashboard ke "Semua Modul" + search; validasi siklus hari ≤ durasi proyek; penyeragaman ScaffTag; seed contoh item Insulasi; penghubungan alur Scaffolding/Insulation ke WBS/QA; eksekusi Black Box, UAT & SUS. | **To Do / In Progress** |

---

## 6. Spesifikasi Non-Fungsional & Verifikasi Teknis (ISO/IEC 25010 & OWASP)

| Aspek | Implementasi & Bukti Verifikasi |
| :--- | :--- |
| **Security & Isolation** | Session server-validated (Better Auth), RBAC per proyek (`project_members`), pencegahan input berbahaya via Zod schema, audit log append-only tanpa mutasi UI. |
| **Data Integrity / Reliability** | Mutasi domain + audit log dibungkus dalam Drizzle DB Transaction (`getDb().transaction`); import Excel menerapkan kebijakan commit atomik (nol commit parsial jika ada baris invalid). |
| **Testability & Quality** | `npm run test:audit` (6/6 pass), `npm run test:progress` (2/2 pass), `npm run typecheck` (0 error), `npm run lint` (0 error, 0 warning), migrasi Drizzle terkontrol (`0001` s.d. `0007`). |
| **Maintainability** | Pemisahan lapisan ketat: `src/app` (Route/UI) → `src/features` (Schema/Actions/Views) → `src/server/services` (Auth & Logic) → `src/server/repositories` (DB Queries) → `src/server/db` (Drizzle Schema). |
