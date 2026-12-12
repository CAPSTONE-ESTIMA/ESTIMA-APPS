import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { qaInspections } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import {
  QA_CLIENT_APPROVAL_META,
  QA_DISCIPLINE_META,
  QA_RESULT_META,
  type QaClientApproval,
  type QaInput,
  type QaResult,
} from "@/features/quality/schema";

function describeQa(row: { recordType: string; inspectionCode: string; discipline: string; result: string }) {
  const type = row.recordType === "ncr" ? "NCR" : "RFI";
  const discipline = QA_DISCIPLINE_META[row.discipline as keyof typeof QA_DISCIPLINE_META]?.label ?? row.discipline;
  const result = QA_RESULT_META[row.result as keyof typeof QA_RESULT_META]?.label ?? row.result;
  return `${type} ${row.inspectionCode} (${discipline}) · result ${result}`;
}

export async function listQaByProject(projectId: string) {
  return getDb()
    .select()
    .from(qaInspections)
    .where(eq(qaInspections.projectId, projectId))
    .orderBy(desc(qaInspections.inspectionDate), desc(qaInspections.createdAt));
}

export async function createQaRecord(projectId: string, actorId: string, input: QaInput) {
  const code = input.inspectionCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(qaInspections)
      .values({
        projectId,
        inspectionCode: code,
        recordType: input.recordType,
        discipline: input.discipline,
        referenceCode: input.referenceCode.trim(),
        area: input.area.trim(),
        title: input.title.trim(),
        inspectorName: input.inspectorName.trim(),
        inspectionDate: input.inspectionDate.trim(),
        result: input.result,
        clientApproval: input.clientApproval,
        findings: input.findings?.trim() || null,
        correctiveAction: input.correctiveAction?.trim() || null,
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "qa.created",
      entityType: "qa_inspection",
      entityId: created.id,
      after: created,
      summary: `${describeQa(created)} diregistrasi`,
      metadata: {
        inspectionCode: created.inspectionCode,
        recordType: created.recordType,
        discipline: created.discipline,
        result: created.result,
      },
    });

    return created;
  });
}

export async function updateQaRecord(
  projectId: string,
  inspectionId: string,
  actorId: string,
  input: QaInput
) {
  const code = input.inspectionCode.trim().toUpperCase();

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(qaInspections)
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(qaInspections)
      .set({
        inspectionCode: code,
        recordType: input.recordType,
        discipline: input.discipline,
        referenceCode: input.referenceCode.trim(),
        area: input.area.trim(),
        title: input.title.trim(),
        inspectorName: input.inspectorName.trim(),
        inspectionDate: input.inspectionDate.trim(),
        result: input.result,
        clientApproval: input.clientApproval,
        findings: input.findings?.trim() || null,
        correctiveAction: input.correctiveAction?.trim() || null,
        updatedAt: new Date(),
      })
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Data inspeksi QA/QC tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "qa.updated",
      entityType: "qa_inspection",
      entityId: updated.id,
      before: existing,
      after: updated,
      summary: `${describeQa(updated)} diperbarui`,
      metadata: {
        inspectionCode: updated.inspectionCode,
        result: updated.result,
        clientApproval: updated.clientApproval,
      },
    });

    return updated;
  });
}

export async function updateQaResultRecord(
  projectId: string,
  inspectionId: string,
  actorId: string,
  result: QaResult,
  clientApproval?: QaClientApproval
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(qaInspections)
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .limit(1)
      .for("update");

    const [updated] = await tx
      .update(qaInspections)
      .set({
        result,
        ...(clientApproval ? { clientApproval } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .returning();

    if (!updated) throw new Error("Data inspeksi QA/QC tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "qa.result_changed",
      entityType: "qa_inspection",
      entityId: updated.id,
      before: existing,
      after: updated,
      summary: `${describeQa(updated)} · client ${QA_CLIENT_APPROVAL_META[updated.clientApproval].label}`,
      metadata: {
        inspectionCode: updated.inspectionCode,
        result: updated.result,
        clientApproval: updated.clientApproval,
      },
    });

    return updated;
  });
}

/** Client approval per inspeksi (SCRUM-60), tanpa menyentuh result. */
export async function updateQaClientApprovalRecord(
  projectId: string,
  inspectionId: string,
  actorId: string,
  clientApproval: QaClientApproval
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(qaInspections)
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .limit(1)
      .for("update");
    if (!existing) throw new Error("Data inspeksi QA/QC tidak ditemukan.");
    if (existing.clientApproval === clientApproval) return existing;

    const [updated] = await tx
      .update(qaInspections)
      .set({ clientApproval, updatedAt: new Date() })
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "qa.client_approval_changed",
      entityType: "qa_inspection",
      entityId: updated.id,
      before: existing,
      after: updated,
      fields: ["clientApproval"],
      summary: `${describeQa(updated)} · client approval ${QA_CLIENT_APPROVAL_META[existing.clientApproval].label} → ${QA_CLIENT_APPROVAL_META[updated.clientApproval].label}`,
      metadata: { inspectionCode: updated.inspectionCode, clientApproval: updated.clientApproval },
    });
    return updated;
  });
}

export async function deleteQaRecord(projectId: string, inspectionId: string, actorId: string) {
  return getDb().transaction(async (tx) => {
    const [deleted] = await tx
      .delete(qaInspections)
      .where(and(eq(qaInspections.id, inspectionId), eq(qaInspections.projectId, projectId)))
      .returning();

    if (!deleted) throw new Error("Data inspeksi QA/QC tidak ditemukan.");

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "qa.deleted",
      entityType: "qa_inspection",
      entityId: deleted.id,
      before: deleted,
      metadata: { inspectionCode: deleted.inspectionCode },
    });

    return deleted;
  });
}
