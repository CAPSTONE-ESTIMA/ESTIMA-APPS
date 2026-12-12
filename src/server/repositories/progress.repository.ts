import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/server/db";
import { progressEntries, projects, user, workItems } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { ParsedProgressEntryInput } from "@/features/progress/schema";

const submitter = alias(user, "submitter");
const reviewer = alias(user, "reviewer");

export async function findProjectConfiguration(projectId: string) {
  const [row] = await getDb()
    .select({ configuration: projects.configuration })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return row?.configuration ?? null;
}

export async function listProgressEntriesByProject(projectId: string) {
  return getDb()
    .select({
      id: progressEntries.id,
      workItemId: progressEntries.workItemId,
      itemCode: workItems.itemCode,
      workItemDescription: workItems.description,
      uom: workItems.uom,
      contractQty: workItems.contractQty,
      periodLabel: progressEntries.periodLabel,
      entryDate: progressEntries.entryDate,
      qtyThisPeriod: progressEntries.qtyThisPeriod,
      evidenceUrl: progressEntries.evidenceUrl,
      remarks: progressEntries.remarks,
      status: progressEntries.status,
      submittedByName: submitter.name,
      reviewNotes: progressEntries.reviewNotes,
      reviewedByName: reviewer.name,
      reviewedAt: progressEntries.reviewedAt,
      createdAt: progressEntries.createdAt,
    })
    .from(progressEntries)
    .innerJoin(workItems, eq(workItems.id, progressEntries.workItemId))
    .leftJoin(submitter, eq(submitter.id, progressEntries.createdBy))
    .leftJoin(reviewer, eq(reviewer.id, progressEntries.reviewedBy))
    .where(eq(progressEntries.projectId, projectId))
    .orderBy(desc(progressEntries.createdAt));
}

export async function createProgressEntryRecord(
  projectId: string,
  actorId: string,
  input: ParsedProgressEntryInput
) {
  return getDb().transaction(async (tx) => {
    const [item] = await tx
      .select({
        id: workItems.id,
        itemCode: workItems.itemCode,
        uom: workItems.uom,
        status: workItems.status,
      })
      .from(workItems)
      .where(and(eq(workItems.id, input.workItemId), eq(workItems.projectId, projectId)))
      .limit(1);

    if (!item) {
      throw new Error("Validasi gagal: Work Item tidak ditemukan atau berasal dari proyek yang berbeda.");
    }
    if (item.status === "on_hold") {
      throw new Error(`Work Item [${item.itemCode}] sedang On Hold dan tidak menerima pengajuan progress.`);
    }

    const [created] = await tx
      .insert(progressEntries)
      .values({
        projectId,
        workItemId: item.id,
        periodLabel: input.periodLabel,
        entryDate: input.entryDate,
        qtyThisPeriod: input.qtyThisPeriod,
        evidenceUrl: input.evidenceUrl,
        remarks: input.remarks,
        status: "submitted",
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "progress.submitted",
      entityType: "progress_entry",
      entityId: created.id,
      summary: `Mengajukan progress [${item.itemCode}] ${created.qtyThisPeriod} ${item.uom} periode ${created.periodLabel}`,
      after: {
        workItemId: item.id,
        itemCode: item.itemCode,
        periodLabel: created.periodLabel,
        entryDate: created.entryDate,
        qtyThisPeriod: created.qtyThisPeriod,
        evidenceUrl: created.evidenceUrl,
        remarks: created.remarks,
        status: created.status,
      },
    });

    return created;
  });
}
