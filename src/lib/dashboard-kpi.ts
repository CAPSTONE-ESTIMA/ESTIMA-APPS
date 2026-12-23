/**
 * KPI Dashboard (UC-17 / SCRUM-77). Approved Actual dan Pending Review tidak pernah dijumlahkan.
 * Pure module (no imports) so it can be unit-tested with node --test.
 */

export interface ProjectKpi {
  projectId: string;
  code: string;
  name: string;
  status: string;
  workItemCount: number;
  /** null = proyek belum punya Work Item, jadi progress belum bisa dihitung. */
  approvedPercent: number | null;
  plannedPercent: number | null;
  pendingPercent: number | null;
  pendingEntries: number;
  manhours: number;
  activePersonnel: number;
  pendingInspections: number;
  openPunch: number;
  catAOpen: number;
  overduePunch: number;
}

export interface KpiTotals extends Omit<ProjectKpi, "projectId" | "code" | "name" | "status"> {
  variancePercent: number | null;
  /** Jumlah proyek yang ikut dihitung dalam persentase progress. */
  measuredProjects: number;
}

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

function average(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length > 0 ? round2(known.reduce((s, v) => s + v, 0) / known.length) : null;
}

export function variance(approved: number | null, planned: number | null): number | null {
  return approved === null || planned === null ? null : round2(approved - planned);
}

/** Totals over one or more projects: counts are summed, progress is the plain average per project. */
export function summarizeKpis(rows: readonly ProjectKpi[]): KpiTotals {
  const sum = (pick: (row: ProjectKpi) => number) => round2(rows.reduce((s, row) => s + pick(row), 0));
  const approvedPercent = average(rows.map((r) => r.approvedPercent));
  const plannedPercent = average(rows.map((r) => r.plannedPercent));
  return {
    workItemCount: sum((r) => r.workItemCount),
    approvedPercent,
    plannedPercent,
    variancePercent: variance(approvedPercent, plannedPercent),
    pendingPercent: average(rows.map((r) => r.pendingPercent)),
    measuredProjects: rows.filter((r) => r.approvedPercent !== null).length,
    pendingEntries: sum((r) => r.pendingEntries),
    manhours: sum((r) => r.manhours),
    activePersonnel: sum((r) => r.activePersonnel),
    pendingInspections: sum((r) => r.pendingInspections),
    openPunch: sum((r) => r.openPunch),
    catAOpen: sum((r) => r.catAOpen),
    overduePunch: sum((r) => r.overduePunch),
  };
}

export interface ModuleSummary {
  slug: string;
  title: string;
  metric: string;
  detail: string;
  /** null = role pengguna tidak punya akses ke halaman modul; ringkasan tetap tampil. */
  href: string | null;
}

export interface SearchableRecord {
  id: string;
  moduleTitle: string;
  code: string;
  label: string;
  href: string;
}

const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Every word of the query must appear somewhere in the module or record text. */
export function searchDashboard(
  query: string,
  modules: readonly ModuleSummary[],
  records: readonly SearchableRecord[],
  limit = 12
): { modules: ModuleSummary[]; records: SearchableRecord[]; totalRecords: number } {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return { modules: [...modules], records: [], totalRecords: 0 };
  const matches = (text: string) => {
    const haystack = normalize(text);
    return words.every((word) => haystack.includes(word));
  };
  const found = records.filter((r) => matches(`${r.moduleTitle} ${r.code} ${r.label}`));
  return {
    modules: modules.filter((m) => matches(`${m.title} ${m.metric} ${m.detail}`)),
    records: found.slice(0, limit),
    totalRecords: found.length,
  };
}
