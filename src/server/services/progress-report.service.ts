import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { projects } from "@/server/db/schema";
import { requireProjectAccess, requireSession } from "@/server/auth/authorization";
import { listProgressEntriesByProject } from "@/server/repositories/progress.repository";
import { listWorkItemsByProject } from "@/server/repositories/wbs.repository";
import { writeAuditEvent } from "@/server/services/audit.service";
import { ReportInputError } from "@/server/services/insulation-report.service";
import { normalizeProjectConfig } from "@/features/project/schema";
import { PROGRESS_STATUS_META } from "@/features/progress/schema";
import { WEIGHT_BASIS_LABELS } from "@/features/excel-export/templates";
import {
  parseIsoDate,
  reportPeriod,
  reportWeek,
  toIsoDate,
  type ReportPeriodType,
  type ReportWeek,
} from "@/lib/insulation-report";
import { itemPeriodQuantities, type DateBucket, type ProgressReportTemplate } from "@/lib/progress-report";
import { buildProgressWorkbook, type QuantitySheet } from "@/lib/progress-workbook";
import { buildSampleRows, buildSampleWorkbook } from "@/lib/progress-sample-workbook";
import { todayInTimeZone } from "@/lib/punch-rules";

/** Same roles that can open the Excel Integration module; the system admin always may. */
export const PROGRESS_EXPORT_ROLES = ["manager", "project_control", "planner"] as const;

export function canExportProgressReport(projectRole: string | null | undefined, systemRole: string | null | undefined) {
  return systemRole === "admin" || (PROGRESS_EXPORT_ROLES as readonly string[]).includes(projectRole ?? "");
}

async function loadProject(projectId: string) {
  let session = await requireSession();
  if ((session.user as { systemRole?: string }).systemRole !== "admin") {
    ({ session } = await requireProjectAccess(projectId, [...PROGRESS_EXPORT_ROLES]));
  }
  const [project] = await getDb().select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) throw new Error("Forbidden");

  const [workItems, entries] = await Promise.all([
    listWorkItemsByProject(projectId),
    listProgressEntriesByProject(projectId),
  ]);
  if (workItems.length === 0) {
    throw new ReportInputError("Proyek ini belum memiliki Work Item. Tambahkan dulu di modul WBS & Work Items.");
  }
  return { session, project, workItems, entries };
}

const filePart = (value: string) => value.replace(/[^A-Za-z0-9_-]+/g, "-");
const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function weekSheet(week: ReportWeek) {
  return {
    name: `W-${week.index} Quantity`,
    title: `WEEKLY QUANTITY PROGRESS W-${week.index}`,
    periodText: `Periode ${toIsoDate(week.start)} s.d. ${toIsoDate(week.end)}`,
    bucketLabels: week.days.map((day, i) => ({ label: `D-${i + 1}`, date: dayLabel(day) })),
    buckets: week.days.map((day) => ({ start: day, end: day })),
  };
}

function monthSheet(monthIndex: number, weeks: ReportWeek[]) {
  const range = (w: ReportWeek) => ({ start: toIsoDate(w.start), end: toIsoDate(w.end) });
  return {
    name: `M-${monthIndex} Quantity`,
    title: `MONTHLY QUANTITY PROGRESS M-${monthIndex}`,
    periodText: `Periode ${range(weeks[0]).start} s.d. ${range(weeks[weeks.length - 1]).end}`,
    bucketLabels: weeks.map((w) => ({ label: `W-${w.index}`, date: `${dayLabel(range(w).start)} - ${dayLabel(range(w).end)}` })),
    buckets: weeks.map(range),
  };
}

/**
 * Builds the client progress workbook for one report period (UC-16 / SCRUM-75).
 * Weeks and months are counted from the project start date, like the insulation export.
 */
export async function exportProgressWorkbook(
  projectId: string,
  template: ProgressReportTemplate,
  requestedType: ReportPeriodType,
  index: number
) {
  const { session, project, workItems, entries } = await loadProject(projectId);
  const start = parseIsoDate(project.startDate);
  if (!start) {
    throw new ReportInputError("Isi Start Date proyek dulu. Periode minggu dan bulan dihitung dari tanggal mulai proyek.");
  }

  const type = template === "weekly" ? "week" : template === "monthly" ? "month" : requestedType;
  let period;
  try {
    period = reportPeriod(start, type, index);
  } catch {
    throw new ReportInputError("Periode laporan tidak valid.");
  }

  const config = normalizeProjectConfig(project.configuration);
  const { weightBasis } = config.calculationRule;
  const periodStart = toIsoDate(period.start);
  const periodEnd = toIsoDate(period.end);
  const today = todayInTimeZone();
  const asOf = periodEnd < today ? periodEnd : today;
  const itemIds = workItems.map((item) => item.id);
  // Entri setelah akhir periode tidak boleh ikut, termasuk pada sheet bulanan dari laporan mingguan.
  const entriesToDate = entries.filter((entry) => entry.entryDate <= periodEnd);

  const monthWeeks = Array.from({ length: 4 }, (_, i) => reportWeek(start, (period.monthIndex - 1) * 4 + i + 1));
  const sheets: (ReturnType<typeof weekSheet> & { buckets: DateBucket[] })[] = [];
  if (template === "weekly" || template === "full") sheets.push(...period.weeks.map(weekSheet));
  if (template === "monthly" || template === "full") sheets.push(monthSheet(period.monthIndex, monthWeeks));

  const quantitySheets: QuantitySheet[] = sheets.map(({ buckets, ...sheet }) => {
    const quantities = itemPeriodQuantities(itemIds, entriesToDate, buckets);
    return { ...sheet, rows: itemIds.map((id) => quantities.get(id)!) };
  });

  const wantsWeighted = template === "weighted" || template === "full";
  const cumulative = itemPeriodQuantities(itemIds, entriesToDate, [{ start: "0000-01-01", end: periodEnd }]);

  const workbook = buildProgressWorkbook({
    project: {
      code: project.code,
      name: project.name,
      client: project.client,
      contract: config.contractNumber,
      location: project.location ?? "",
    },
    weightBasisLabel: WEIGHT_BASIS_LABELS[weightBasis],
    asOf,
    items: workItems.map((item) => ({
      itemCode: item.itemCode,
      wbs: item.wbsCode,
      equipmentOrTag: item.equipmentOrTag ?? "",
      description: item.description,
      uom: item.uom,
      contractQty: item.contractQty,
      weight: Math.max(0, weightBasis === "contract_qty" ? item.contractQty : item.weightFactor),
      plannedQty: item.plannedQtyToDate,
    })),
    quantitySheets,
    weighted: wantsWeighted
      ? itemIds.map((id) => ({ approvedQty: cumulative.get(id)!.buckets[0], pendingQty: cumulative.get(id)!.pending }))
      : null,
    entries:
      template === "full"
        ? [...entriesToDate]
            .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.itemCode.localeCompare(b.itemCode))
            .map((entry) => ({
              entryDate: entry.entryDate,
              periodLabel: entry.periodLabel,
              itemCode: entry.itemCode,
              uom: entry.uom,
              qty: entry.qtyThisPeriod,
              statusLabel: PROGRESS_STATUS_META[entry.status].label,
              isApproved: entry.status === "approved",
              isPending: entry.status === "submitted" || entry.status === "draft",
              submittedBy: entry.submittedByName ?? "",
              reviewedBy: entry.reviewedByName ?? "",
              notes: [entry.remarks, entry.reviewNotes].filter(Boolean).join(" | "),
            }))
        : null,
    includeSummary: template === "full",
  });

  const periodCode = `${type === "week" ? "W" : "M"}-${index}`;
  const filename = `${filePart(project.code)}_${template}-progress_${periodCode}.xlsx`;
  const content = await workbook.xlsx.writeBuffer();

  // Audit ditulis sebelum file dikirim: jika pencatatan gagal, ekspor juga gagal.
  await writeAuditEvent(getDb(), {
    projectId,
    actorId: session.user.id,
    action: "report.progress_exported",
    entityType: "report",
    entityId: `${projectId}:progress-${template}-${periodCode}`,
    summary: `Export Excel progress ${template} ${periodCode} (${periodStart} s.d. ${periodEnd})`,
    metadata: { template, period: type, index, periodStart, periodEnd, workItemCount: workItems.length, filename },
  });

  return { content, filename };
}

/** Contoh workbook import berisi Work Item proyek aktif (PRD 2.2 / SCRUM-76). */
export async function exportSampleImportWorkbook(projectId: string) {
  const { session, project, workItems, entries } = await loadProject(projectId);
  const recorded = new Map<string, number>();
  for (const entry of entries) {
    if (entry.status === "returned") continue;
    recorded.set(entry.workItemId, (recorded.get(entry.workItemId) ?? 0) + entry.qtyThisPeriod);
  }
  const rows = buildSampleRows(
    workItems.map((item) => ({ ...item, recordedQty: recorded.get(item.id) ?? 0 })),
    todayInTimeZone()
  );
  if (rows.length === 0) {
    throw new ReportInputError("Semua Work Item sudah penuh atau On Hold, jadi tidak ada baris contoh yang bisa diimport.");
  }

  const filename = `${filePart(project.code)}_contoh-import-progress.xlsx`;
  const content = await buildSampleWorkbook(`${project.code} - ${project.name}`, rows).xlsx.writeBuffer();
  await writeAuditEvent(getDb(), {
    projectId,
    actorId: session.user.id,
    action: "report.import_sample_downloaded",
    entityType: "report",
    entityId: `${projectId}:import-sample`,
    summary: `Unduh contoh workbook import (${rows.length} Work Item)`,
    metadata: { rowCount: rows.length, filename },
  });
  return { content, filename };
}
