import "server-only";
import { getVisibleModules, type ModuleIconName } from "@/config/modules";
import { listProjectScaffolds } from "@/server/services/scaffolding.service";
import { listProjectInsulationWorks } from "@/server/services/insulation.service";
import { listProjectPlanningActivities } from "@/server/services/planning.service";
import { listProjectManpower } from "@/server/services/manpower.service";
import { listProjectMaterials } from "@/server/services/material.service";
import { listProjectQaInspections } from "@/server/services/quality.service";
import { listProjectPunchItems } from "@/server/services/punchlist.service";
import { listProjectWorkItems } from "@/server/services/wbs.service";
import { getProjectProgressRule, listProjectProgressEntries } from "@/server/services/progress.service";
import type { ProjectSummary } from "@/features/project/schema";
import { isMaterialLowStock } from "@/features/materials/schema";
import { calcScaffoldVolume } from "@/features/scaffolding/schema";
import { computeCanonicalProgress } from "@/lib/progress-engine";
import { isPunchOverdue, todayInTimeZone } from "@/lib/punch-rules";
import type { ModuleSummary, ProjectKpi, SearchableRecord } from "@/lib/dashboard-kpi";

/** Every list below re-checks project membership on the server. */
async function loadKpiSources(projectId: string) {
  const [workItems, entries, rule, manpower, scaffolds, insulation, qa, punch] = await Promise.all([
    listProjectWorkItems(projectId),
    listProjectProgressEntries(projectId),
    getProjectProgressRule(projectId),
    listProjectManpower(projectId),
    listProjectScaffolds(projectId),
    listProjectInsulationWorks(projectId),
    listProjectQaInspections(projectId),
    listProjectPunchItems(projectId),
  ]);
  return { workItems, entries, rule, manpower, scaffolds, insulation, qa, punch };
}

type KpiSources = Awaited<ReturnType<typeof loadKpiSources>>;

function toProjectKpi(project: ProjectSummary, data: KpiSources): ProjectKpi {
  const today = todayInTimeZone();
  const progress = computeCanonicalProgress(data.workItems, data.entries, data.rule.weightBasis);
  const measured = data.workItems.length > 0;
  const openPunch = data.punch.filter((p) => p.status !== "closed");

  return {
    projectId: project.id,
    code: project.code,
    name: project.name,
    status: project.status,
    workItemCount: data.workItems.length,
    approvedPercent: measured ? progress.approvedActualPercent : null,
    plannedPercent: measured ? progress.plannedPercent : null,
    pendingPercent: measured ? progress.pendingPercent : null,
    pendingEntries: data.entries.filter((e) => e.status === "submitted").length,
    manhours: data.manpower.reduce((s, m) => s + m.regularHoursTotal + m.overtimeHoursTotal, 0),
    activePersonnel: data.manpower.filter((m) => m.status === "active").length,
    pendingInspections:
      data.scaffolds.filter((s) => s.status === "ready_for_inspection" || s.status === "re_inspection").length +
      data.insulation.filter((i) => i.status === "qc_inspection").length +
      data.qa.filter((q) => q.result === "pending" || q.result === "re_inspection").length,
    openPunch: openPunch.length,
    catAOpen: openPunch.filter((p) => p.category === "cat_a").length,
    overduePunch: data.punch.filter((p) => isPunchOverdue(p, today)).length,
  };
}

export async function getProjectKpis(projects: readonly ProjectSummary[]): Promise<ProjectKpi[]> {
  return Promise.all(projects.map(async (project) => toProjectKpi(project, await loadKpiSources(project.id))));
}

/** KPI, ringkasan "Semua Modul", dan indeks pencarian untuk proyek aktif. */
export async function getActiveProjectDashboard(project: ProjectSummary, systemRole: string) {
  const [data, planning, materials] = await Promise.all([
    loadKpiSources(project.id),
    listProjectPlanningActivities(project.id),
    listProjectMaterials(project.id),
  ]);
  const kpi = toProjectKpi(project, data);
  const { workItems, scaffolds, insulation, qa, punch, manpower } = data;

  const visible = new Set<string>(getVisibleModules(systemRole, project.role, project.disabledModules).map((m) => m.slug));
  const card = (slug: ModuleIconName, title: string, metric: string, detail: string): ModuleSummary => ({
    slug,
    title,
    metric,
    detail,
    href: visible.has(slug) ? `/${slug}` : null,
  });
  const count = <T,>(rows: T[], test: (row: T) => boolean) => rows.filter(test).length;
  const volume = scaffolds
    .filter((s) => s.status !== "closed")
    .reduce((sum, s) => sum + calcScaffoldVolume(s.lengthM, s.widthM, s.heightM), 0);

  const modules: ModuleSummary[] = [
    card("wbs", "WBS & Work Items", `${workItems.length} item`, `${count(workItems, (w) => w.status === "completed")} selesai, ${count(workItems, (w) => w.status === "on_hold")} on hold`),
    card("planning", "Planning & Progress", `${planning.length} aktivitas`, `${count(planning, (a) => a.status === "delayed" || a.status === "at_risk")} terlambat atau berisiko, ${kpi.pendingEntries} entri menunggu review`),
    card("scaffolding", "Scaffolding", `${scaffolds.length} unit`, `${count(scaffolds, (s) => s.tagStatus === "green")} Green, ${count(scaffolds, (s) => s.tagStatus === "yellow")} Yellow, ${count(scaffolds, (s) => s.tagStatus === "red")} Red, ${volume.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m³`),
    card("insulation", "Insulation", `${insulation.length} item`, `${count(insulation, (i) => i.status === "completed")} selesai, ${count(insulation, (i) => i.status === "qc_inspection")} menunggu QC`),
    card("quality", "QA/QC", `${qa.length} RFI/NCR`, `${count(qa, (q) => q.result === "passed")} passed, ${count(qa, (q) => q.result === "pending" || q.result === "re_inspection")} menunggu hasil`),
    card("punchlist", "Punch List", `${punch.length} temuan`, `${kpi.openPunch} terbuka, ${kpi.catAOpen} Cat A, ${kpi.overduePunch} lewat tenggat`),
    card("manpower", "Manpower", `${manpower.length} personel`, `${kpi.activePersonnel} aktif di site`),
    card("materials", "Materials", `${materials.length} SKU`, `${count(materials, (m) => isMaterialLowStock(m))} low stock`),
  ];

  const titleOf = new Map(modules.map((m) => [m.slug, m.title]));
  const records = (slug: ModuleIconName, rows: { id: string; code: string; label: string }[]): SearchableRecord[] =>
    visible.has(slug)
      ? rows.map((row) => ({ ...row, id: `${slug}:${row.id}`, moduleTitle: titleOf.get(slug) ?? slug, href: `/${slug}` }))
      : [];

  const searchIndex = [
    ...records("wbs", workItems.map((w) => ({ id: w.id, code: w.itemCode, label: w.description }))),
    ...records("planning", planning.map((a) => ({ id: a.id, code: a.activityCode, label: a.name }))),
    ...records("scaffolding", scaffolds.map((s) => ({ id: s.id, code: s.scaffoldCode, label: `${s.area}, ${s.location}` }))),
    ...records("insulation", insulation.map((i) => ({ id: i.id, code: i.workCode, label: `${i.equipmentOrLine}, ${i.area}` }))),
    ...records("quality", qa.map((q) => ({ id: q.id, code: q.inspectionCode, label: q.title }))),
    ...records("punchlist", punch.map((p) => ({ id: p.id, code: p.punchCode, label: p.description }))),
    ...records("manpower", manpower.map((m) => ({ id: m.id, code: m.employeeCode, label: `${m.fullName}, ${m.position}` }))),
    ...records("materials", materials.map((m) => ({ id: m.id, code: m.materialCode, label: m.name }))),
  ];

  return { kpi, modules, searchIndex };
}
