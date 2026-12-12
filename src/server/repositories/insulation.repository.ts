import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { insulationWorks } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import { resolveWorkItemLink } from "@/server/repositories/wbs.repository";
import { stageDirection } from "@/lib/insulation-stages";
import { contractSurfaceM2, isPipeCategory, surfaceFactor, type SurfaceRule } from "@/lib/insulation-surface";
import {
  INSULATION_STATUS_META,
  describeInsulationSpec,
  describeInsulationSurface,
  type InsulationInput,
  type InsulationStatus,
} from "@/features/insulation/schema";

/** SCRUM-85 columns; pipe fields are only kept for pipe categories. */
function surfaceColumns(input: InsulationInput) {
  const pipe = isPipeCategory(input.equipmentCategory);
  return {
    equipmentCategory: input.equipmentCategory || null,
    pipeSizeInch: pipe ? input.pipeSizeInch?.trim() || null : null,
    pipeOdMm: pipe ? input.pipeOdMm ?? null : null,
    itemCount: input.itemCount ?? null,
    unitRate: input.unitRate ?? null,
  };
}

function surfaceMetadata(row: Parameters<typeof surfaceFactor>[0], rule: SurfaceRule) {
  return { surfaceFactor: surfaceFactor(row, rule), contractM2: contractSurfaceM2(row, rule) };
}

export async function listInsulationByProject(projectId: string) {
  return getDb()
    .select()
    .from(insulationWorks)
    .where(eq(insulationWorks.projectId, projectId))
    .orderBy(desc(insulationWorks.updatedAt), desc(insulationWorks.createdAt));
}

export async function createInsulationRecord(
  projectId: string,
  actorId: string,
  input: InsulationInput,
  rule: SurfaceRule
) {
  const normalizedCode = input.workCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const linkedWorkItem = await resolveWorkItemLink(tx, projectId, input.workItemId);
    const [created] = await tx
      .insert(insulationWorks)
      .values({
        projectId,
        workCode: normalizedCode,
        area: input.area.trim(),
        workPackage: input.workPackage.trim(),
        equipmentOrLine: input.equipmentOrLine.trim(),
        insulationType: input.insulationType,
        material: input.material.trim(),
        thicknessMm: input.thicknessMm,
        claddingType: input.claddingType.trim(),
        dimension: input.dimension?.trim() || null,
        ...surfaceColumns(input),
        quantity: input.quantity,
        unit: input.unit,
        status: input.status,
        progressPercent: input.progressPercent,
        notes: input.notes?.trim() || null,
        workItemId: linkedWorkItem?.id ?? null,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "insulation.created",
      entityType: "insulation_work",
      entityId: created.id,
      summary:
        `Meregister insulasi [${created.workCode}] ${created.equipmentOrLine} — ${describeInsulationSpec(created)}` +
        `; ${describeInsulationSurface(created, rule)}` +
        (linkedWorkItem ? `; tertaut ke Work Item [${linkedWorkItem.itemCode}]` : ""),
      after: created,
      ignoreFields: ["workItemId"],
      metadata: {
        workCode: created.workCode,
        workItemCode: linkedWorkItem?.itemCode ?? null,
        status: created.status,
        progressPercent: created.progressPercent,
        ...surfaceMetadata(created, rule),
      },
    });

    return created;
  });
}

export async function updateInsulationRecord(
  projectId: string,
  workId: string,
  actorId: string,
  input: InsulationInput,
  rule: SurfaceRule
) {
  const normalizedCode = input.workCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(insulationWorks)
      .where(and(eq(insulationWorks.id, workId), eq(insulationWorks.projectId, projectId)))
      .limit(1)
      .for("update");

    if (!existing) throw new Error("Item insulasi tidak ditemukan.");
    const linkedWorkItem = await resolveWorkItemLink(tx, projectId, input.workItemId);

    const [updated] = await tx
      .update(insulationWorks)
      .set({
        workCode: normalizedCode,
        area: input.area.trim(),
        workPackage: input.workPackage.trim(),
        equipmentOrLine: input.equipmentOrLine.trim(),
        insulationType: input.insulationType,
        material: input.material.trim(),
        thicknessMm: input.thicknessMm,
        claddingType: input.claddingType.trim(),
        dimension: input.dimension?.trim() || null,
        ...surfaceColumns(input),
        quantity: input.quantity,
        unit: input.unit,
        status: input.status,
        progressPercent: input.progressPercent,
        notes: input.notes?.trim() || null,
        workItemId: linkedWorkItem?.id ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(insulationWorks.id, workId), eq(insulationWorks.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Item insulasi tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "insulation.updated",
      entityType: "insulation_work",
      entityId: updated.id,
      summary:
        `Memperbarui insulasi [${updated.workCode}] — ${describeInsulationSpec(updated)}` +
        `; ${describeInsulationSurface(updated, rule)}` +
        (existing.status !== updated.status
          ? `; stage ${INSULATION_STATUS_META[existing.status].label} → ${INSULATION_STATUS_META[updated.status].label}`
          : "") +
        (existing.workItemId !== updated.workItemId
          ? linkedWorkItem
            ? `; ditautkan ke Work Item [${linkedWorkItem.itemCode}]`
            : "; tautan Work Item dilepas"
          : ""),
      before: existing,
      after: updated,
      ignoreFields: ["workItemId"],
      metadata: {
        workCode: updated.workCode,
        workItemCode: linkedWorkItem?.itemCode ?? null,
        status: updated.status,
        progressPercent: updated.progressPercent,
        ...surfaceMetadata(updated, rule),
      },
    });

    return updated;
  });
}

export async function updateInsulationStatusRecord(
  projectId: string,
  workId: string,
  actorId: string,
  status: InsulationStatus,
  progressPercent: number
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(insulationWorks)
      .where(and(eq(insulationWorks.id, workId), eq(insulationWorks.projectId, projectId)))
      .limit(1)
      .for("update");

    if (!existing) throw new Error("Item insulasi tidak ditemukan.");
    // Same stage and progress: nothing changed, so nothing to record in the audit trail.
    if (existing.status === status && existing.progressPercent === progressPercent) return existing;

    const [updated] = await tx
      .update(insulationWorks)
      .set({
        status,
        progressPercent,
        updatedAt: new Date(),
      })
      .where(and(eq(insulationWorks.id, workId), eq(insulationWorks.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Item insulasi tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "insulation.status_changed",
      entityType: "insulation_work",
      entityId: updated.id,
      summary:
        `Stage insulasi [${updated.workCode}]: ${INSULATION_STATUS_META[existing.status].label} → ` +
        `${INSULATION_STATUS_META[status].label} (${existing.progressPercent}% → ${progressPercent}%)` +
        (stageDirection(existing.status, status) === "backward" ? " — mundur / rework" : ""),
      before: { status: existing.status, progressPercent: existing.progressPercent },
      after: { status, progressPercent },
      metadata: {
        workCode: updated.workCode,
        fromStatus: existing.status,
        toStatus: status,
        direction: stageDirection(existing.status, status),
        status,
        progressPercent,
      },
    });

    return updated;
  });
}

export async function deleteInsulationRecord(projectId: string, workId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [deleted] = await tx
      .delete(insulationWorks)
      .where(and(eq(insulationWorks.id, workId), eq(insulationWorks.projectId, projectId)))
      .returning();

    if (!deleted) throw new Error("Item insulasi tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "insulation.deleted",
      entityType: "insulation_work",
      entityId: deleted.id,
      summary: `Menghapus insulasi [${deleted.workCode}] ${deleted.equipmentOrLine} — ${describeInsulationSpec(deleted)}`,
      before: deleted,
      metadata: {
        workCode: deleted.workCode,
      },
    });

    return deleted;
  });
}
