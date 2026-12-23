// Development seeder: fills two demo projects with realistic data for every ESTIMA module and
// creates one test account per project role. Safe to run repeatedly: existing rows (matched by
// their per-project code, user email or membership) are left untouched.
//
//   npm run db:seed
//
// Optional env vars:
//   ESTIMA_SEED_PROJECT   fill only this project code (default: PRJ-TEST-01 and the smaller PRJ-TEST-02;
//                         a project that does not exist yet is created)
//   ESTIMA_SEED_PASSWORD  password for the test accounts (12–128 chars; prompted if unset)
//
// Pass --dry-run to run everything inside a transaction that is rolled back.
import { config } from "dotenv";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { hashPassword } from "better-auth/crypto";
import { seedProgress } from "./seed-progress.mjs";

config({ path: ".env.local", quiet: true });
config({ quiet: true });
const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set DATABASE_URL in .env.local first.");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed with NODE_ENV=production.");

const DEMO_PROJECTS = [
  { code: "PRJ-TEST-01", name: "Shutdown Maintenance CDU & HTU", client: "PT Kilang Nusantara Contoh", location: "Cilegon, Banten", contract: "CTR-2026-014", rates: { manpowerHourlyRate: 45000, materialDefaultUnitRate: 85000 }, small: false },
  // Tarif sengaja kosong supaya rekap biaya menampilkan "Belum tersedia".
  { code: "PRJ-TEST-02", name: "Revamp Insulasi HTU Fase 2", client: "PT Petrokimia Contoh", location: "Gresik, Jawa Timur", contract: "CTR-2026-021", rates: { manpowerHourlyRate: null, materialDefaultUnitRate: null }, small: true },
];
const ONLY_PROJECT = process.env.ESTIMA_SEED_PROJECT?.trim();
const TARGETS = ONLY_PROJECT
  ? [DEMO_PROJECTS.find((p) => p.code === ONLY_PROJECT) ?? { ...DEMO_PROJECTS[0], code: ONLY_PROJECT, name: "Seeded Test Project" }]
  : DEMO_PROJECTS;
const DAYS_BEFORE_TODAY = 46;
const EMAIL_DOMAIN = "estima.test";
const DRY_RUN = process.argv.includes("--dry-run");
class DryRun extends Error {}

// ---------- helpers ----------
let seed = 20261212;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const pad = (n, w = 3) => String(n).padStart(w, "0");
const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

async function askPassword() {
  if (process.env.ESTIMA_SEED_PASSWORD) return process.env.ESTIMA_SEED_PASSWORD;
  if (!process.stdin.isTTY) throw new Error("Use an interactive terminal or set ESTIMA_SEED_PASSWORD.");
  let muted = false;
  const output = new Writable({ write(c, e, d) { if (!muted) process.stdout.write(c, e); d(); } });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  process.stdout.write("Password for all seeded test accounts (hidden; 12–128 characters): ");
  muted = true;
  const password = await rl.question("");
  muted = false;
  process.stdout.write("\n");
  rl.close();
  return password;
}

// ---------- reference data ----------
const AREAS = ["Unit 100 - CDU", "Unit 200 - HTU", "Unit 300 - Utilities", "Tank Farm", "Pipe Rack PR-01", "Flare Area"];
const WORK_PACKAGES = ["WP-SCF-01", "WP-SCF-02", "WP-INS-01", "WP-INS-02", "WP-CLD-01"];
const FIRST = ["Budi", "Agus", "Slamet", "Joko", "Rizky", "Dedi", "Hendra", "Yusuf", "Wahyu", "Fajar", "Andi", "Eko", "Rudi", "Bayu", "Taufik", "Arif", "Imam", "Doni", "Sigit", "Teguh"];
const LAST = ["Santoso", "Pratama", "Hidayat", "Saputra", "Wijaya", "Kurniawan", "Setiawan", "Nugroho", "Siregar", "Simanjuntak", "Gunawan", "Firmansyah"];
const person = () => `${pick(FIRST)} ${pick(LAST)}`;

const TEST_USERS = [
  ["management", "Maya Management"],
  ["manager", "Rangga Project Manager"],
  ["project_control", "Putri Project Control"],
  ["supervisor", "Sutrisno Supervisor"],
  ["inspector", "Indah QA Inspector"],
  ["warehouse", "Wawan Warehouse"],
  ["planner", "Pandu Planner"],
  ["viewer", "Vina Viewer"],
];

// ---------- row builders (snake_case columns) ----------
function buildRows(projectId, actorId, start, today) {
  const base = { project_id: projectId, created_by: actorId };
  const rows = {};

  const scaffoldStatuses = ["requested", "approved", "erection", "ready_for_inspection", "inspected", "ready_for_use", "ready_for_use", "ready_for_use", "modification", "re_inspection", "dismantling", "closed"];
  rows.scaffolds = Array.from({ length: 24 }, (_, i) => {
    const status = scaffoldStatuses[i % scaffoldStatuses.length];
    const inspected = ["inspected", "ready_for_use", "modification", "re_inspection", "dismantling"].includes(status);
    // Siklus 7 hari: sebagian besar inspeksi masih berlaku, beberapa sengaja overdue.
    const last = inspected ? addDays(today, -int(1, 9)) : null;
    return {
      ...base,
      scaffold_code: `SCF-${pad(i + 1)}`,
      area: pick(AREAS),
      location: `EL +${int(2, 40)}.000, Grid ${pick("ABCDEFG")}${int(1, 12)}`,
      requester: person(),
      purpose: pick(["Akses insulasi line", "Akses inspeksi vessel", "Perbaikan cladding", "Akses painting", "Akses valve maintenance"]),
      scaffold_type: pick(["Tube & Clamp", "Cuplock", "Ringlock", "Mobile Tower", "Hanging"]),
      load_class: pick(["Light Duty (225 kg/m²)", "Medium Duty (450 kg/m²)", "Heavy Duty (675 kg/m²)"]),
      length_m: round(2 + rand() * 18),
      width_m: round(0.9 + rand() * 2),
      height_m: round(2 + rand() * 25),
      tag_status: status === "ready_for_use" ? "green" : status === "modification" || status === "re_inspection" ? "yellow" : status === "closed" ? "none" : "red",
      status,
      required_date: addDays(start, int(-3, 30)),
      last_inspection_date: last,
      next_inspection_date: last ? addDays(last, 7) : null,
      notes: i % 5 === 0 ? "Perlu koordinasi dengan operator area sebelum erection." : null,
    };
  });

  const insStatuses = ["not_started", "material_ready", "surface_ready", "insulation_installed", "cladding_installed", "qc_inspection", "punch_list", "completed"];
  const insProgress = { not_started: 0, material_ready: 10, surface_ready: 25, insulation_installed: 55, cladding_installed: 80, qc_inspection: 90, punch_list: 95, completed: 100 };
  rows.insulation_works = Array.from({ length: 30 }, (_, i) => {
    const status = insStatuses[i % insStatuses.length];
    const type = pick(["hot", "hot", "hot", "cold", "cryogenic", "acoustic", "personnel_protection"]);
    const kind = pick(["piping", "piping", "vessel", "process_package", "storage_tank"]);
    const size = pick([4, 6, 8, 10, 12]);
    const od = { 4: 100, 6: 150, 8: 200, 10: 250, 12: 300 }[size];
    const line = { piping: `${size}"-P-${int(1000, 1999)}-A1`, vessel: `V-${int(100, 399)}`, process_package: `E-${int(100, 399)}`, storage_tank: `T-${int(10, 99)}` }[kind];
    return {
      ...base,
      work_code: `INS-${pad(i + 1)}`,
      area: pick(AREAS),
      work_package: pick(WORK_PACKAGES.filter((w) => w.includes("INS") || w.includes("CLD"))),
      equipment_or_line: line,
      insulation_type: type,
      material: type === "cold" || type === "cryogenic" ? pick(["PIR Foam", "Cellular Glass"]) : pick(["Rockwool", "Calcium Silicate", "Ceramic Fiber"]),
      thickness_mm: pick([25, 40, 50, 75, 100]),
      cladding_type: pick(["Aluminium 0.7 mm", "SS 304 0.5 mm", "Galvanized 0.5 mm"]),
      equipment_category: kind,
      pipe_size_inch: kind === "piping" ? `${size}"` : null,
      pipe_od_mm: kind === "piping" ? od : null,
      dimension: kind === "piping" ? `Ø ${size}"` : null,
      quantity: round(5 + rand() * 250),
      unit: kind === "piping" ? "m" : "m2",
      unit_rate: pick([395000, 425000, 540000, 690000]),
      status,
      progress_percent: insProgress[status],
      notes: null,
    };
  });

  const planStatuses = ["completed", "on_track", "on_track", "at_risk", "delayed", "not_started"];
  rows.planning_activities = Array.from({ length: 20 }, (_, i) => {
    const status = planStatuses[i % planStatuses.length];
    const ps = addDays(start, i * 2);
    const pf = addDays(ps, int(5, 20));
    const planned = status === "not_started" ? 0 : int(30, 100);
    const actual = status === "completed" ? 100 : status === "not_started" ? 0 : status === "on_track" ? planned : Math.max(0, planned - int(10, 30));
    return {
      ...base,
      activity_code: `ACT-${pad(i + 1)}`,
      name: pick(["Erection scaffolding", "Insulasi piping", "Cladding equipment", "Dismantle scaffolding", "QC walkdown", "Mobilisasi material"]) + ` ${pick(AREAS).split(" - ")[0]}`,
      area: pick(AREAS),
      work_package: pick(WORK_PACKAGES),
      discipline: pick(["scaffolding", "insulation", "general", "qa_qc"]),
      weight_percent: 5,
      planned_start: ps,
      planned_finish: pf,
      actual_start: status === "not_started" ? null : addDays(ps, int(0, 3)),
      actual_finish: status === "completed" ? addDays(pf, int(-2, 3)) : null,
      planned_progress: planned,
      actual_progress: actual,
      status,
      constraints: status === "delayed" ? "Menunggu permit kerja dari client" : status === "at_risk" ? "Material cladding belum datang" : null,
    };
  });

  rows.daily_reports = Array.from({ length: 14 }, (_, i) => {
    const mp = int(25, 60);
    return {
      ...base,
      report_code: `DR-${pad(i + 1)}`,
      report_date: addDays(start, i),
      shift: i % 4 === 3 ? "night" : "day",
      weather: pick(["clear", "clear", "cloudy", "rain", "high_wind"]),
      area: pick(AREAS),
      supervisor_name: person(),
      manpower_count: mp,
      regular_hours: mp * 8,
      overtime_hours: mp * int(0, 3),
      activities_summary: `Erection ${int(2, 6)} scaffold, insulasi ${int(20, 80)} m² line ${int(6, 12)}", cladding ${int(10, 40)} m² di ${pick(AREAS)}.`,
      constraints: i % 3 === 0 ? "Hujan siang hari, pekerjaan di ketinggian dihentikan 2 jam." : null,
      safety_notes: "TBT pagi dilakukan, tidak ada insiden.",
      status: i < 10 ? "approved" : i < 12 ? "submitted" : i === 12 ? "rejected" : "draft",
    };
  });

  const trades = [["scaffolding", "Scaffolder"], ["scaffolding", "Scaffolder"], ["insulation", "Insulator"], ["insulation", "Insulator"], ["cladding", "Cladder"], ["qa_qc", "QC Inspector"], ["hse", "HSE Officer"], ["helper", "Helper"], ["supervision", "Foreman"]];
  rows.manpower_records = Array.from({ length: 40 }, (_, i) => {
    const [trade, position] = trades[i % trades.length];
    return {
      ...base,
      employee_code: `ERS-${pad(i + 2)}`,
      full_name: person(),
      position,
      trade,
      crew: `Crew ${"ABCD"[i % 4]}`,
      certification: trade === "scaffolding" ? "Scaffolder Tingkat Dasar (Kemnaker)" : trade === "hse" ? "Ahli K3 Umum" : trade === "qa_qc" ? "Insulation Inspector" : i % 3 === 0 ? "BNSP K3 Umum" : null,
      cert_expiry: i % 7 === 0 ? addDays(start, int(-10, 20)) : addDays(start, int(90, 700)),
      mobilization_date: addDays(start, -int(0, 30)),
      regular_hours_total: int(40, 200),
      overtime_hours_total: int(0, 40),
      status: i % 13 === 0 ? "demobilized" : i % 11 === 0 ? "on_leave" : i % 9 === 0 ? "standby" : "active",
      notes: null,
    };
  });

  const mats = [
    ["Tube 6m Galvanized", "scaffolding", "batang"], ["Coupler Swivel", "scaffolding", "pcs"], ["Coupler Double", "scaffolding", "pcs"],
    ["Scaffold Board 4m", "scaffolding", "lembar"], ["Base Plate", "scaffolding", "pcs"], ["Rockwool 50mm", "insulation", "m2"],
    ["Rockwool 75mm", "insulation", "m2"], ["Calcium Silicate Pipe Section", "insulation", "m"], ["PIR Foam 40mm", "insulation", "m2"],
    ["Aluminium Sheet 0.7mm", "cladding", "lembar"], ["SS 304 Sheet 0.5mm", "cladding", "lembar"], ["SS Band 19mm", "cladding", "roll"],
    ["Self Tapping Screw", "consumables", "box"], ["Sealant Silicone", "consumables", "tube"], ["Binding Wire", "consumables", "roll"],
    ["Safety Harness Double Lanyard", "ppe_tools", "set"], ["Helm Safety", "ppe_tools", "pcs"], ["Cordless Drill", "ppe_tools", "unit"],
  ];
  rows.materials = mats.map(([name, category, unit], i) => {
    const available = int(0, 500);
    const min = int(20, 80);
    return {
      ...base,
      material_code: `MAT-${pad(i + 1)}`,
      name,
      category,
      warehouse: pick(["WH-Main", "WH-Site A", "Laydown Area"]),
      unit,
      stock_available: available,
      stock_reserved: int(0, 100),
      stock_issued: int(0, 400),
      min_stock: min,
      lifecycle_status: available < min ? "reserved" : pick(["available", "available", "issued", "installed", "returned", "damaged_lost"]),
      notes: available < min ? "Stok di bawah minimum, perlu PR." : null,
    };
  });

  const results = ["passed", "passed", "passed", "conditional", "failed", "re_inspection", "pending"];
  rows.qa_inspections = Array.from({ length: 22 }, (_, i) => {
    const ncr = i % 6 === 5;
    const result = ncr ? "failed" : results[i % results.length];
    const discipline = pick(["scaffolding", "insulation", "material", "work_package"]);
    return {
      ...base,
      inspection_code: ncr ? `NCR-${pad(i + 1)}` : `QI-${pad(i + 1)}`,
      record_type: ncr ? "ncr" : "inspection",
      discipline,
      reference_code: discipline === "scaffolding" ? `SCF-${pad(int(1, 24))}` : discipline === "insulation" ? `INS-${pad(int(1, 30))}` : discipline === "material" ? `MAT-${pad(int(1, 18))}` : pick(WORK_PACKAGES),
      area: pick(AREAS),
      title: ncr ? "Ketebalan insulasi tidak sesuai spesifikasi" : pick(["Inspeksi scaffold sebelum digunakan", "Inspeksi ketebalan insulasi", "Inspeksi overlap cladding", "Receiving inspection material", "Walkdown work package"]),
      inspector_name: person(),
      inspection_date: addDays(start, int(0, 25)),
      result,
      client_approval: result === "passed" ? pick(["approved", "approved", "pending"]) : result === "failed" ? "rejected" : result === "pending" ? "pending" : "na",
      findings: result === "passed" ? null : pick(["Overlap cladding kurang dari 50 mm", "Toe board belum terpasang", "Sealant belum diaplikasikan di joint", "Ketebalan 40 mm, spek 50 mm"]),
      corrective_action: result === "passed" || result === "pending" ? null : "Perbaiki sesuai ITP dan ajukan re-inspeksi.",
    };
  });

  const punchStatuses = ["open", "assigned", "rework", "ready_for_inspection", "re_inspection", "rejected", "closed", "closed"];
  rows.punch_items = Array.from({ length: 18 }, (_, i) => {
    const status = punchStatuses[i % punchStatuses.length];
    return {
      ...base,
      punch_code: `PL-${pad(i + 1)}`,
      area: pick(AREAS),
      reference_code: pick([`INS-${pad(int(1, 30))}`, `SCF-${pad(int(1, 24))}`]),
      category: pick(["cat_a", "cat_b", "cat_b", "cat_c"]),
      priority: pick(["critical", "high", "medium", "medium", "low"]),
      description: pick(["Cladding penyok di elbow", "Insulasi terbuka di flange", "Sealant retak", "Tag scaffold hilang", "Banding kendor", "Weather jacket belum terpasang"]),
      pic_name: person(),
      due_date: addDays(today, int(-4, 14)),
      corrective_action: status === "open" ? null : "Ganti / perbaiki item dan foto dokumentasi.",
      status,
    };
  });

  const hseTypes = ["tbt", "tbt", "tbt", "ptw", "ptw", "observation", "observation", "incident", "audit"];
  rows.hse_records = Array.from({ length: 24 }, (_, i) => {
    const type = hseTypes[i % hseTypes.length];
    return {
      ...base,
      record_code: `HSE-${pad(i + 1)}`,
      record_type: type,
      record_date: addDays(start, Math.floor(i / 2)),
      area: pick(AREAS),
      title: { tbt: "Toolbox talk: bekerja di ketinggian", ptw: `Permit kerja panas ${pick(AREAS)}`, observation: pick(["Pekerja tidak pakai harness", "Housekeeping area kerja kurang", "APD lengkap, good practice"]), incident: "Near miss: material jatuh dari scaffold", audit: "Audit HSE mingguan" }[type],
      pic_name: person(),
      attendees_count: type === "tbt" ? int(15, 60) : type === "audit" ? int(3, 8) : 0,
      severity: type === "incident" ? pick(["medium", "high"]) : type === "observation" ? pick(["info", "low", "medium"]) : "info",
      status: type === "incident" ? pick(["open", "in_progress"]) : pick(["closed", "closed", "in_progress", "open"]),
      details: type === "incident" ? "Kunci pas jatuh dari level 3, area sudah dibarikade. Investigasi sedang berjalan." : null,
    };
  });

  const commercial = [
    ["boq", "Sewa & erection scaffolding", "WP-SCF-01", "m3", 4200, 185000],
    ["boq", "Dismantle scaffolding", "WP-SCF-01", "m3", 4200, 65000],
    ["boq", "Insulasi hot piping Rockwool 50mm + Al cladding", "WP-INS-01", "m2", 2500, 425000],
    ["boq", "Insulasi cold PIR 40mm + SS cladding", "WP-INS-02", "m2", 800, 690000],
    ["boq", "Insulasi equipment Calcium Silicate", "WP-INS-01", "m2", 600, 540000],
    ["boq", "Removable insulation box valve", "WP-CLD-01", "pcs", 120, 1850000],
    ["variation_order", "VO-01 Tambahan scaffold Tank Farm", "WP-SCF-02", "m3", 650, 195000],
    ["variation_order", "VO-02 Re-insulasi line terdampak hujan", "WP-INS-01", "m2", 180, 425000],
    ["progress_billing", "Progress billing #1", "WP-SCF-01", "lot", 1, 450000000],
    ["progress_billing", "Progress billing #2", "WP-INS-01", "lot", 1, 620000000],
    ["cost_entry", "Biaya manpower Desember", "WP-SCF-01", "lot", 1, 285000000],
    ["cost_entry", "Pembelian Rockwool batch 1", "WP-INS-01", "lot", 1, 175000000],
  ];
  const comStatuses = { boq: ["approved"], variation_order: ["submitted", "approved"], progress_billing: ["paid", "invoiced"], cost_entry: ["approved", "draft"] };
  rows.commercial_items = commercial.map(([type, title, wp, unit, qty, rate], i) => ({
    ...base,
    item_code: `${{ boq: "BOQ", variation_order: "VO", progress_billing: "PB", cost_entry: "CE" }[type]}-${pad(i + 1)}`,
    item_type: type,
    title,
    work_package: wp,
    unit,
    quantity: qty,
    unit_rate_idr: rate,
    billed_percent: type === "boq" ? int(0, 60) : type === "progress_billing" ? 100 : 0,
    status: pick(comStatuses[type]),
    notes: null,
  }));

  const docs = [
    ["drawing", "General Arrangement Unit 100", "Piping"], ["drawing", "Scaffold Layout Tank Farm", "Scaffolding"],
    ["isometric", `Isometric line 8"-P-1203-A1`, "Piping"], ["isometric", `Isometric line 12"-P-1451-A1`, "Piping"],
    ["itp", "ITP Insulation Works", "Insulation"], ["itp", "ITP Scaffolding Works", "Scaffolding"],
    ["method_statement", "Method Statement Erection & Dismantle Scaffold", "Scaffolding"], ["method_statement", "Method Statement Hot Insulation", "Insulation"],
    ["certificate", "Sertifikat Material Rockwool (MTC)", "Insulation"], ["certificate", "Load Test Certificate Scaffold", "Scaffolding"],
    ["transmittal", "Transmittal TR-001 ke Client", "General"], ["other", "Daftar Kontak Proyek", "General"],
  ];
  const docStatuses = ["approved", "approved", "for_review", "draft", "superseded"];
  rows.project_documents = docs.map(([category, title, discipline], i) => ({
    ...base,
    doc_number: `DOC-${{ drawing: "DWG", isometric: "ISO", itp: "ITP", method_statement: "MS", certificate: "CERT", transmittal: "TR", other: "GEN" }[category]}-${pad(i + 1)}`,
    title,
    category,
    discipline,
    revision: `Rev ${int(0, 3)}`,
    author_name: person(),
    issue_date: addDays(start, int(-20, 15)),
    file_url: null,
    status: docStatuses[i % docStatuses.length],
    notes: null,
  }));

  return rows;
}

const UNIQUE_COLUMNS = {
  scaffolds: "scaffold_code",
  insulation_works: "work_code",
  planning_activities: "activity_code",
  daily_reports: "report_code",
  manpower_records: "employee_code",
  materials: "material_code",
  qa_inspections: "inspection_code",
  punch_items: "punch_code",
  hse_records: "record_code",
  commercial_items: "item_code",
  project_documents: "doc_number",
};

// ---------- main ----------
const sql = postgres(connectionString, { max: 1, onnotice: () => {} });
try {
  const password = await askPassword();
  if (password.length < 12 || password.length > 128) throw new Error("Password must be 12–128 characters.");
  const passwordHash = await hashPassword(password);

  const today = new Date().toISOString().slice(0, 10);
  const summary = await sql.begin(async (tx) => {
    const [admin] = await tx`SELECT id FROM users WHERE system_role = 'admin' ORDER BY created_at LIMIT 1`;
    if (!admin) throw new Error("No administrator found. Run `node scripts/create-admin.mjs` first.");

    // Test accounts, one per project role.
    const users = [];
    const usersByRole = {};
    for (const [role, name] of TEST_USERS) {
      const email = `${role.replace("_", "")}@${EMAIL_DOMAIN}`;
      let [u] = await tx`SELECT id FROM users WHERE email = ${email}`;
      if (!u) {
        const id = randomUUID();
        await tx`INSERT INTO users (id, name, email, email_verified, system_role) VALUES (${id}, ${name}, ${email}, true, 'member')`;
        await tx`INSERT INTO accounts (id, account_id, provider_id, user_id, password) VALUES (${randomUUID()}, ${id}, 'credential', ${id}, ${passwordHash})`;
        u = { id };
      }
      usersByRole[role] = u.id;
      users.push({ role, email });
    }

    const counts = {};
    for (const target of TARGETS) {
      let [project] = await tx`SELECT id, start_date FROM projects WHERE code = ${target.code}`;
      if (!project) {
        const id = randomUUID();
        const startDate = addDays(today, -DAYS_BEFORE_TODAY);
        const configuration = { template: "scaffolding_insulation", defaultUnit: "m2", scaffoldInspectionCycleDays: 7, contractNumber: target.contract, costBasis: target.rates };
        // Proyek kecil diberi waktu lebih awal supaya proyek utama menjadi proyek aktif default.
        const createdAt = new Date(Date.now() - (target.small ? 60_000 : 0));
        [project] = await tx`
          INSERT INTO projects (id, code, name, client, location, start_date, end_date, status, configuration, created_at)
          VALUES (${id}, ${target.code}, ${target.name}, ${target.client}, ${target.location}, ${startDate}, ${addDays(startDate, 120)}, 'active', ${tx.json(configuration)}, ${createdAt})
          RETURNING id, start_date`;
        await tx`INSERT INTO project_members (project_id, user_id, role) VALUES (${id}, ${admin.id}, 'manager') ON CONFLICT DO NOTHING`;
        await tx`INSERT INTO audit_logs (id, project_id, actor_id, action, entity_type, entity_id, metadata)
          VALUES (${randomUUID()}, ${id}, ${admin.id}, 'project.created', 'project', ${id}, ${tx.json({ summary: `Seeder membuat proyek [${target.code}]`, source: "seed" })})`;
      }
      const start = project.start_date ?? today;
      for (const [role] of TEST_USERS) {
        await tx`INSERT INTO project_members (project_id, user_id, role) VALUES (${project.id}, ${usersByRole[role]}, ${role}) ON CONFLICT DO NOTHING`;
      }

      // Module data. The smaller project only takes the first rows of each register.
      const projectCounts = {};
      for (const [table, all] of Object.entries(buildRows(project.id, admin.id, start, today))) {
        const list = target.small ? all.slice(0, 8) : all;
        const withIds = list.map((r) => ({ id: randomUUID(), ...r }));
        const inserted = await tx`
          INSERT INTO ${tx(table)} ${tx(withIds)}
          ON CONFLICT (project_id, ${tx(UNIQUE_COLUMNS[table])}) DO NOTHING
          RETURNING id`;
        projectCounts[table] = inserted.length;
      }
      Object.assign(projectCounts, await seedProgress(tx, { projectId: project.id, adminId: admin.id, usersByRole, start, today, small: target.small }));
      counts[target.code] = projectCounts;

      await tx`INSERT INTO audit_logs (id, project_id, actor_id, action, entity_type, entity_id, metadata)
        VALUES (${randomUUID()}, ${project.id}, ${admin.id}, 'seed.applied', 'project', ${project.id},
          ${tx.json({ summary: `Seeder mengisi data uji untuk [${target.code}]`, source: "seed", inserted: projectCounts })})`;
    }
    if (DRY_RUN) throw Object.assign(new DryRun(), { result: { users, counts } });
    return { users, counts };
  }).catch((e) => { if (e instanceof DryRun) return e.result; throw e; });

  const codes = TARGETS.map((t) => t.code).join(", ");
  console.log(DRY_RUN ? `Dry run for ${codes} (rolled back, nothing saved).` : `Seeded ${codes}.`);
  const tables = Object.keys(Object.values(summary.counts)[0]);
  console.table(Object.fromEntries(tables.map((t) => [t, Object.fromEntries(TARGETS.map(({ code }) => [code, summary.counts[code][t]]))])));
  console.log("Test accounts (all share the password you entered):");
  console.table(summary.users);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
