import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { projects } from "@/server/db/schema";
import { requireProjectAccess, requireSession } from "@/server/auth/authorization";
import { listInsulationByProject } from "@/server/repositories/insulation.repository";
import { listProgressEntriesByProject } from "@/server/repositories/progress.repository";
import { writeAuditEvent } from "@/server/services/audit.service";
import { normalizeProjectConfig } from "@/features/project/schema";
import { INSULATION_TYPE_META } from "@/features/insulation/schema";
import {
  EQUIPMENT_CATEGORY_META,
  INSULATION_GROUP_META,
  contractSurfaceM2,
  groupInsulationRows,
  insulationRowCode,
  isPipeCategory,
  surfaceFactor,
  surfaceMultiplier,
  type EquipmentCategory,
} from "@/lib/insulation-surface";
import { parseIsoDate, reportPeriod, rowQuantities, toIsoDate, type ReportPeriodType } from "@/lib/insulation-report";
import {
  buildInsulationWorkbook,
  insulationWorkbookFilename,
  type InsulationWorkbookModel,
  type WorkbookItemRow,
  type WorkbookMaterial,
} from "@/lib/insulation-workbook";

/** Project roles allowed to export the client progress workbook (SCRUM-86); system admin always may. */
export const INSULATION_EXPORT_ROLES = ["manager", "project_control"] as const;

export function canExportInsulationReport(projectRole: string | null | undefined, systemRole: string | null | undefined) {
  return systemRole === "admin" || (INSULATION_EXPORT_ROLES as readonly string[]).includes(projectRole ?? "");
}

export class ReportInputError extends Error {}

async function authorizeExport(projectId: string) {
  const session = await requireSession();
  const systemRole = (session.user as { systemRole?: string }).systemRole ?? "member";
  if (systemRole === "admin") return session;
  const { session: memberSession } = await requireProjectAccess(projectId, [...INSULATION_EXPORT_ROLES]);
  return memberSession;
}

const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

function sheetUnitOf(category: string | null): "m" | "ea" | "m2" {
  if (category === "valves") return "ea";
  if (category === "piping" || category === "fittings") return "m";
  return "m2";
}

/**
 * Builds the "Quantity Progress Sheet Insulation" workbook for one week (W-n) or one
 * month (M-n = 4 weeks). Only approved progress entries are counted. Writes an audit event.
 */
export async function exportInsulationProgressWorkbook(projectId: string, type: ReportPeriodType, index: number) {
  const session = await authorizeExport(projectId);
  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) throw new Error("Forbidden");

  const projectStart = parseIsoDate(project.startDate);
  if (!projectStart) {
    throw new ReportInputError("Isi Start Date proyek dulu: periode minggu/bulan dihitung dari tanggal mulai proyek.");
  }
  let period;
  try {
    period = reportPeriod(projectStart, type, index);
  } catch {
    throw new ReportInputError("Periode laporan tidak valid.");
  }

  const config = normalizeProjectConfig(project.configuration);
  const rule = config.calculationRule.insulationSurface;
  const [records, entries] = await Promise.all([listInsulationByProject(projectId), listProgressEntriesByProject(projectId)]);

  const prepared = records.map((record) => {
    const factor = surfaceFactor(record, rule);
    const contractM2 = contractSurfaceM2(record, rule) ?? 0;
    return { record, factor: factor ?? 0, missing: factor === null, contractM2 };
  });

  const quantities = rowQuantities(
    prepared.map((p) => ({
      id: p.record.id,
      workItemId: p.record.workItemId,
      weight: p.contractM2,
      sheetUnit: sheetUnitOf(p.record.equipmentCategory),
      factor: p.factor,
    })),
    entries.map((e) => ({
      workItemId: e.workItemId,
      entryDate: e.entryDate,
      qty: Number(e.qtyThisPeriod),
      uom: e.uom,
      status: e.status,
    })),
    toIsoDate(period.start),
    toIsoDate(period.end)
  );

  const byId = new Map(prepared.map((p) => [p.record.id, p]));
  const grouped = groupInsulationRows(
    prepared.map((p) => p.record),
    (r) => byId.get(r.id)?.contractM2 ?? 0
  );

  const toRow = (record: (typeof records)[number]): WorkbookItemRow => {
    const p = byId.get(record.id)!;
    const category = (record.equipmentCategory ?? "other") as EquipmentCategory;
    const pipe = isPipeCategory(record.equipmentCategory) && !p.missing;
    const q = quantities.get(record.id) ?? { daily: {}, previousM2: 0 };
    const remarks = [p.missing ? "PERLU DILENGKAPI: OD / tebal pipa" : "", record.notes ?? ""].filter(Boolean).join(" · ");
    return {
      id: record.id,
      code: insulationRowCode(record.insulationType, record.equipmentCategory),
      tag: record.equipmentOrLine,
      description: pipe ? EQUIPMENT_CATEGORY_META[category].itemLabel : record.dimension || EQUIPMENT_CATEGORY_META[category].itemLabel,
      itemCount: record.itemCount,
      pipeSizeInch: record.pipeSizeInch,
      pipeOdMm: record.pipeOdMm,
      thicknessMm: record.thicknessMm,
      isPipe: pipe,
      multiplier: surfaceMultiplier(record, rule),
      factor: p.factor,
      contractM2: p.contractM2,
      totalPrice: Math.round(p.contractM2 * (record.unitRate ?? 0)),
      // Rounded once here so the cached formula results equal what Excel recalculates.
      daily: Object.fromEntries(Object.entries(q.daily).map(([day, qty]) => [day, round4(qty)])),
      previousM2: round4(q.previousM2),
      remarks,
    };
  };

  const materials: WorkbookMaterial[] = [];
  const seenMaterial = new Map<string, { thk: Set<number>; types: Set<string> }>();
  for (const r of records) {
    const entry = seenMaterial.get(r.material) ?? { thk: new Set(), types: new Set() };
    entry.thk.add(r.thicknessMm);
    entry.types.add(INSULATION_TYPE_META[r.insulationType]?.label ?? r.insulationType);
    seenMaterial.set(r.material, entry);
  }
  for (const [material, info] of seenMaterial) {
    materials.push({
      section: "A",
      material,
      dimension: `Thk. ${[...info.thk].sort((a, b) => a - b).join(" / ")} mm`,
      application: [...info.types].join(", "),
      remarks: "",
    });
  }
  for (const cladding of new Set(records.map((r) => r.claddingType))) {
    materials.push({ section: "B", material: cladding, dimension: "", application: "Cladding / jacketing", remarks: "" });
  }

  const model: InsulationWorkbookModel = {
    project: {
      name: project.name,
      client: project.client,
      contract: config.contractNumber,
      location: project.location ?? "",
    },
    period,
    groups: grouped.map((g) => ({
      label: INSULATION_GROUP_META[g.group].sheetLabel,
      categories: g.categories.map((c) => ({
        label: EQUIPMENT_CATEGORY_META[c.category].sheetLabel,
        rows: c.rows.map(toRow),
      })),
    })),
    materials,
  };

  const workbook = buildInsulationWorkbook(model);
  const filename = insulationWorkbookFilename(project.code, { type, index });
  const totalM2 = model.groups
    .flatMap((g) => g.categories.flatMap((c) => c.rows))
    .reduce((sum, r) => sum + Object.values(r.daily).reduce((s, v) => s + v, 0) * r.factor, 0);

  await writeAuditEvent(db, {
    projectId,
    actorId: session.user.id,
    action: "report.insulation_exported",
    entityType: "report",
    entityId: `${projectId}:${type}-${index}`,
    summary: `Export Excel progress insulasi ${type === "week" ? `W-${index}` : `M-${index}`} (${toIsoDate(period.start)} s/d ${toIsoDate(period.end)})`,
    metadata: {
      period: type,
      index,
      periodStart: toIsoDate(period.start),
      periodEnd: toIsoDate(period.end),
      rowCount: records.length,
      periodM2: Math.round(totalM2 * 100) / 100,
      filename,
    },
  });

  return { workbook, filename, rowCount: records.length };
}
