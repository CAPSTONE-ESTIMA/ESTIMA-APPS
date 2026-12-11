# Entity Relationship Diagram (ERD) — ESTIMA Capstone System

Dokumen ini memetakan struktur basis data **PostgreSQL (Drizzle ORM)** yang **benar-benar telah diimplementasikan** pada [schema.ts](file:///c:/Users/HP/Downloads/VideoFoto%20Saya/Telyu/Semester%207/ESTIMA-APPS/src/server/db/schema.ts) dan diselaraskan dengan ruang lingkup Proposal Capstone (**UC-P1 s.d. UC-P8 / UC-01 s.d. UC-18**).

> [!NOTE]
> Terdapat 4 tabel fase lanjutan (`daily_reports`, `hse_records`, `commercial_items`, `project_documents`) yang masih dipertahankan di database agar migrasi non-destruktif, namun dikeluarkan dari ruang lingkup aktif Fase Capstone sesuai **Subbab 3.4.1.c** sehingga tidak dimasukkan ke ERD inti di bawah.

---

## 1. ERD Utama — Domain Inti ESTIMA Capstone

```mermaid
erDiagram
    users {
        text id PK
        text name
        text email UK
        boolean email_verified
        text system_role "admin | member"
        timestamp created_at
    }

    sessions {
        text id PK
        text token UK
        text user_id FK
        timestamp expires_at
        text ip_address
    }

    accounts {
        text id PK
        text user_id FK
        text provider_id
        text password
    }

    projects {
        text id PK
        text code UK
        text name
        text client
        text location
        text start_date
        text end_date
        text status "draft | active | completed | archived"
        jsonb configuration "enabledModules, calculationRule, costBasis"
        timestamp created_at
    }

    project_members {
        text project_id PK,FK
        text user_id PK,FK
        text role "management | manager | project_control | supervisor | inspector | warehouse | planner | viewer"
    }

    audit_logs {
        text id PK
        text project_id FK
        text actor_id FK
        text action
        text entity_type
        text entity_id
        jsonb metadata "summary, before, after, changes"
        timestamp created_at
    }

    wbs_nodes {
        text id PK
        text project_id FK
        text parent_id FK "self-reference"
        text code UK
        text name
        text node_type "area | work_package | discipline"
        text discipline "scaffolding | insulation | general"
        integer sort_order
        text created_by FK
    }

    work_items {
        text id PK
        text project_id FK
        text wbs_node_id FK
        text item_code UK
        text equipment_or_tag
        text description
        text discipline "scaffolding | insulation | general"
        text uom
        double contract_qty
        double weight_factor
        double planned_qty_to_date
        text status "active | inactive"
        text created_by FK
    }

    progress_entries {
        text id PK
        text project_id FK
        text work_item_id FK
        text period_label
        text entry_date
        double qty_this_period
        text evidence_url
        text overrun_classification "none | revised_quantity | variation | approved_overrun | measurement_adjustment | correction"
        text status "draft | submitted | approved | returned"
        text review_notes
        text reviewed_by FK
        timestamp reviewed_at
        text source_batch_id FK
        text created_by FK
    }

    planning_activities {
        text id PK
        text project_id FK
        text activity_code UK
        text name
        text area
        text work_package
        text discipline
        double weight_percent
        text planned_start
        text planned_finish
        integer planned_progress
        integer actual_progress
        text status
        text created_by FK
    }

    excel_import_profiles {
        text id PK
        text project_id FK
        text name UK
        text version UK
        text sheet_name
        integer header_row
        integer data_start_row
        text date_format
        jsonb column_mapping
        text created_by FK
    }

    excel_import_batches {
        text id PK
        text project_id FK
        text profile_id FK
        text profile_name
        text period_label
        text file_name
        text checksum_sha256
        integer total_rows
        integer valid_rows
        integer warning_rows
        integer rejected_rows
        text status "committed | cancelled"
        text uploaded_by FK
        timestamp committed_at
    }

    scaffolds {
        text id PK
        text project_id FK
        text scaffold_code UK
        text area
        text location
        text scaffold_type
        text load_class
        double length_m
        double width_m
        double height_m
        text tag_status "green | yellow | red | none"
        text status "10-stage lifecycle"
        text created_by FK
    }

    insulation_works {
        text id PK
        text project_id FK
        text work_code UK
        text area
        text work_package
        text equipment_or_line
        text insulation_type
        text material
        integer thickness_mm
        double quantity
        text unit
        text status "8-stage lifecycle"
        integer progress_percent
        text created_by FK
    }

    qa_inspections {
        text id PK
        text project_id FK
        text inspection_code UK
        text record_type "inspection | ncr"
        text discipline
        text reference_code
        text area
        text inspector_name
        text inspection_date
        text result "pending | passed | conditional | failed | re_inspection"
        text client_approval
        text created_by FK
    }

    punch_items {
        text id PK
        text project_id FK
        text punch_code UK
        text area
        text reference_code
        text category "cat_a | cat_b | cat_c"
        text priority
        text description
        text pic_name
        text due_date
        text status "open | assigned | rework | ready_for_inspection | re_inspection | rejected | closed"
        text created_by FK
    }

    manpower_records {
        text id PK
        text project_id FK
        text employee_code UK
        text full_name
        text position
        text trade
        text crew
        text cert_expiry
        double regular_hours_total
        double overtime_hours_total
        text status
        text created_by FK
    }

    materials {
        text id PK
        text project_id FK
        text material_code UK
        text name
        text category
        text warehouse
        text unit
        double stock_available
        double stock_reserved
        double stock_issued
        double min_stock
        text lifecycle_status
        text created_by FK
    }

    material_transactions {
        text id PK
        text project_id FK
        text material_id FK
        text work_item_code
        text tx_type "request | issue | return"
        double quantity
        text reference_no
        text notes
        text actor_id FK
        timestamp created_at
    }

    %% Auth & RBAC
    users ||--o{ sessions : "memiliki sesi"
    users ||--o{ accounts : "memiliki kredensial"
    users ||--o{ project_members : "ditugaskan ke"
    projects ||--o{ project_members : "memiliki anggota"
    projects ||--o{ audit_logs : "mencatat audit"
    users ||--o{ audit_logs : "melakukan aksi"

    %% WBS, Work Items & Progress Approval
    projects ||--o{ wbs_nodes : "memiliki struktur WBS"
    wbs_nodes |o--o{ wbs_nodes : "parent-child"
    projects ||--o{ work_items : "memiliki work item"
    wbs_nodes ||--o{ work_items : "mengelompokkan"
    projects ||--o{ progress_entries : "mencatat progress"
    work_items ||--o{ progress_entries : "diukur oleh"
    users |o--o{ progress_entries : "mengajukan / mereview"
    projects ||--o{ planning_activities : "memiliki jadwal"

    %% Excel Integration
    projects ||--o{ excel_import_profiles : "mengonfigurasi mapping"
    projects ||--o{ excel_import_batches : "riwayat import"
    excel_import_profiles |o--o{ excel_import_batches : "digunakan oleh"
    excel_import_batches |o--o{ progress_entries : "menghasilkan entri"

    %% Field Operations & QA/QC
    projects ||--o{ scaffolds : "register scaffolding"
    projects ||--o{ insulation_works : "register insulation"
    projects ||--o{ qa_inspections : "inspeksi QA/QC"
    projects ||--o{ punch_items : "temuan punch list"

    %% Resources (Manpower & Material Mutations)
    projects ||--o{ manpower_records : "personel & manhour"
    projects ||--o{ materials : "master stok material"
    projects ||--o{ material_transactions : "riwayat mutasi"
    materials ||--o{ material_transactions : "request / issue / return"
```

---

## 2. Sub-ERD Fokus: Canonical Progress & Integrasi Excel (UC-05, UC-07, UC-08, UC-15)

Diagram ringkas ini cocok untuk ditempel di tiket Jira atau Bab IV laporan untuk menjelaskan alur **WBS → Work Item → Excel Staging Import → Progress Approval → Audit Trail**:

```mermaid
erDiagram
    projects ||--o{ wbs_nodes : "1..*"
    wbs_nodes |o--o{ wbs_nodes : "parent_id"
    wbs_nodes ||--o{ work_items : "1..*"
    projects ||--o{ excel_import_profiles : "mapping profile"
    excel_import_profiles |o--o{ excel_import_batches : "dipakai batch"
    excel_import_batches |o--o{ progress_entries : "source_batch_id"
    work_items ||--o{ progress_entries : "qty & evidence"
    users ||--o{ progress_entries : "created_by / reviewed_by"
    projects ||--o{ audit_logs : "immutable log"
```

---

## 3. Kamus Entitas & Keterlacakan ke Use Case Proposal

| Domain | Tabel Database | Modul Web | Use Case Proposal | Kunci Unik / Isolasi Proyek |
| :--- | :--- | :--- | :--- | :--- |
| **Auth & RBAC** | `users`, `sessions`, `accounts`, `verifications`, `auth_rate_limits` | `/login`, `/administration` | `UC-01`, `UC-02` | `users.email` (UK), `sessions.token` (UK) |
| **Project & Config** | `projects`, `project_members` | `/projects`, `/projects/[projectKey]` | `UC-03`, `UC-04` | `projects.code` (UK), `(project_id, user_id)` (PK) |
| **Audit Trail** | `audit_logs` | `/administration`, `/projects/[projectKey]` | `UC-P1..UC-P8` | Index `(project_id, created_at)` · Append-only |
| **WBS & Work Items** | `wbs_nodes`, `work_items` | `/wbs` | `UC-05` | `(project_id, code)` (UK), `(project_id, item_code)` (UK) |
| **Progress & Approval** | `progress_entries`, `planning_activities` | `/planning`, `/dashboard` | `UC-06`, `UC-07`, `UC-08`, `UC-17` | Index `(project_id, status)`, `(work_item_id, entry_date)` |
| **Excel Integration** | `excel_import_profiles`, `excel_import_batches` | `/excel-integration` | `UC-04`, `UC-15`, `UC-16` | `(project_id, name, version)` (UK) · SHA-256 checksum |
| **Field Operations** | `scaffolds`, `insulation_works` | `/scaffolding`, `/insulation` | `UC-09`, `UC-10` | `(project_id, scaffold_code)`, `(project_id, work_code)` |
| **QA/QC & Punch List** | `qa_inspections`, `punch_items` | `/quality`, `/punchlist` | `UC-11`, `UC-12` | `(project_id, inspection_code)`, `(project_id, punch_code)` |
| **Resources & Cost** | `manpower_records`, `materials`, `material_transactions` | `/manpower`, `/materials`, `/reports` | `UC-13`, `UC-14`, `UC-18` | `(project_id, employee_code)`, `(project_id, material_code)` |

---

## 4. Template Backlog Jira Siap Pakai (Hasil Penyesuaian Laporan Capstone)

Kamu bisa langsung menyalin daftar item backlog berikut ke Jira untuk mendokumentasikan pekerjaan revisi & fitur inti yang baru kita selesaikan:

| Rekomendasi Tiket Jira | Judul Task / Story | Use Case & Tabel Terkait | Status |
| :--- | :--- | :--- | :--- |
| **SCRUM-12** *(sudah ada di board!)* | **Implement basic WBS and work item structure** — Hierarki `wbs_nodes` (Area/Work Package) + `work_items` (`contract_qty`, `uom`, `weight_factor`, `planned_qty_to_date`) dengan proteksi anti-siklus & audit trail. | `UC-05` · `wbs_nodes`, `work_items` | **Siap In Review / Done** |
| **SCRUM-14** *(sudah ada di board!)* | **Define Project Progress canonical data model & approval workflow** — Engine perhitungan kanonis (`Previous`, `This Period`, `Cumulative Approved`, `Pending Terpisah`, `Weighted %`, Overrun warning + klasifikasi) & antrian approval `Disetujui`/`Dikembalikan` dengan alasan wajib. | `UC-06`, `UC-07`, `UC-08`, `UC-17` · `progress_entries`, `work_items` | **Siap In Review / Done** |
| **SCRUM-20** *(baru)* | **Align Capstone Phase 1 scope & 7 RACI RBAC roles** — Perampingan sidebar/Dashboard/Config sesuai Subbab 3.4 (menempatkan HSE, Commercial, Documents, Daily Reports ke Fase Lanjutan) + dukungan 7 peran RACI (`Management`, `PM`, `Project Control`, `Supervisor`, `Inspector`, `Warehouse`, `Admin`) & pemisahan `Calculation Rule` dari Excel Mapping. | `UC-02`, `UC-04` · `project_members`, `projects.configuration` | **Siap In Review / Done** |
| **SCRUM-21** *(baru)* | **Implement 5-stage Configurable Excel Import & Client Template Export** — Profil mapping fleksibel (termasuk preset *Project Shell*), 5 tahap import (Upload → Staging → Validasi Invalid/Warning → Preview → Commit Atomik + SHA-256 & Audit), dan export `.xlsx` multi-sheet (Quantity, Weighted, Full Workbook). | `UC-15`, `UC-16` · `excel_import_profiles`, `excel_import_batches`, `progress_entries` | **Siap In Review / Done** |
| **SCRUM-22** *(baru)* | **Implement Material Request/Issue/Return mutations & Resource Cost Recap** — Pemisahan Request material (saldo tetap) vs Mutasi Gudang Issue/Return (validasi stok anti-negatif & return ≤ issue) serta Rekap Biaya Sumber Daya baca-saja di `/reports`. | `UC-14`, `UC-18` · `materials`, `material_transactions`, `manpower_records` | **Siap In Review / Done** |
