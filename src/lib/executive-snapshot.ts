/**
 * Executive Snapshot (PRD 4.9 — SCRUM-70): ringkasan progress, kualitas, dan sumber daya
 * dalam satu struktur yang dipakai bersama oleh tampilan /reports, cetak PDF, dan ekspor CSV.
 * Modul murni supaya bisa di-unit-test dengan node --test.
 */

/** Sama dengan COST_NOT_AVAILABLE_LABEL di src/lib/cost-recap.ts (ditulis ulang agar bisa di-load node --test). */
const COST_NOT_AVAILABLE_LABEL = "Belum tersedia";

export interface ExecutiveSnapshot {
  generatedOn: string;
  project: { code: string; name: string; client: string; location: string | null };
  progress: {
    /** Approved Actual vs Planned dari canonical progress engine (Work Item). */
    workItemCount: number;
    approvedActualPercent: number | null;
    plannedPercent: number | null;
    pendingPercent: number | null;
    variancePercent: number | null;
    overrunItemCount: number;
    /** Master schedule (aktivitas planning berbobot). */
    scheduleActualPercent: number | null;
    scheduleBaselinePercent: number | null;
  };
  quality: {
    rfiEvaluated: number;
    rfiPassed: number;
    passRate: number | null;
    clientApprovalRate: number | null;
    openNcr: number;
    openPunch: number;
    catAOpen: number;
    overduePunch: number;
  };
  resources: {
    activeManpower: number;
    totalManpower: number;
    manhours: number;
    manpowerCost: number | null;
    materialCost: number | null;
    totalCost: number | null;
    lowStockItems: number;
    openMaterialRequests: number;
  };
}

/** Status headline: blocker kualitas / stok menurunkan status. */
export function snapshotHealth(s: ExecutiveSnapshot): { level: "ok" | "attention"; reasons: string[] } {
  const reasons: string[] = [];
  if (s.quality.catAOpen > 0) reasons.push(`${s.quality.catAOpen} Cat A blocker`);
  if (s.quality.overduePunch > 0) reasons.push(`${s.quality.overduePunch} punch overdue`);
  if (s.resources.lowStockItems > 0) reasons.push(`${s.resources.lowStockItems} low stock`);
  if (s.progress.variancePercent !== null && s.progress.variancePercent < -5) {
    reasons.push(`progress ${s.progress.variancePercent}% di bawah rencana`);
  }
  return { level: reasons.length > 0 ? "attention" : "ok", reasons };
}

function pct(value: number | null): string {
  return value === null ? "—" : `${value}%`;
}

function idr(value: number | null): string {
  return value === null ? COST_NOT_AVAILABLE_LABEL : String(Math.round(value));
}

/** Baris CSV [Bagian, Indikator, Nilai, Keterangan] untuk ekspor Executive Snapshot. */
export function snapshotToRows(s: ExecutiveSnapshot): string[][] {
  const p = s.progress;
  const q = s.quality;
  const r = s.resources;
  return [
    ["Proyek", "Kode", s.project.code, ""],
    ["Proyek", "Nama", s.project.name, ""],
    ["Proyek", "Klien", s.project.client, s.project.location ?? ""],
    ["Proyek", "Tanggal Snapshot", s.generatedOn, ""],
    ["Progress", "Approved Actual (%)", pct(p.approvedActualPercent), `${p.workItemCount} Work Item`],
    ["Progress", "Planned (%)", pct(p.plannedPercent), ""],
    ["Progress", "Variance (%)", pct(p.variancePercent), "Approved Actual − Planned"],
    ["Progress", "Pending Review (%)", pct(p.pendingPercent), "Belum masuk Approved Actual"],
    ["Progress", "Work Item Overrun", String(p.overrunItemCount), ""],
    ["Progress", "Schedule Actual (%)", pct(p.scheduleActualPercent), `Baseline ${pct(p.scheduleBaselinePercent)}`],
    ["Kualitas", "RFI Pass Rate (%)", pct(q.passRate), `${q.rfiPassed}/${q.rfiEvaluated} RFI passed`],
    ["Kualitas", "Client Approval (%)", pct(q.clientApprovalRate), ""],
    ["Kualitas", "NCR Terbuka", String(q.openNcr), ""],
    ["Kualitas", "Punch Open", String(q.openPunch), `${q.catAOpen} Cat A · ${q.overduePunch} overdue`],
    ["Sumber Daya", "Manpower Aktif", String(r.activeManpower), `dari ${r.totalManpower} personel`],
    ["Sumber Daya", "Total Manhour", String(r.manhours), "Regular + overtime"],
    ["Sumber Daya", "Biaya Manpower (IDR)", idr(r.manpowerCost), ""],
    ["Sumber Daya", "Biaya Material (IDR)", idr(r.materialCost), "Qty issued × valuasi default"],
    ["Sumber Daya", "Total Biaya Sumber Daya (IDR)", idr(r.totalCost), "Non-accounting"],
    ["Sumber Daya", "Material Low Stock", String(r.lowStockItems), ""],
    ["Sumber Daya", "Permintaan Material Terbuka", String(r.openMaterialRequests), ""],
  ];
}
