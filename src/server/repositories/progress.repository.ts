import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/server/db";
import { progressEntries, projects, user, workItems } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { ParsedProgressEntryInput, ParsedProgressReviewInput } from "@/features/progress/schema";
import {
  OVERRUN_CLASSIFICATION_LABELS,
  evaluateOverrun,
  type OverrunPolicy,
} from "@/lib/progress-overrun";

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
      overrunClassification: progressEntries.overrunClassification,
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
  input: ParsedProgressEntryInput,
  overrunPolicy: OverrunPolicy
) {
  return getDb().transaction(async (tx) => {
    const [item] = await tx
      .select({
        id: workItems.id,
        itemCode: workItems.itemCode,
        uom: workItems.uom,
        status: workItems.status,
        contractQty: workItems.contractQty,
      })
      .from(workItems)
      .where(and(eq(workItems.id, input.workItemId), eq(workItems.projectId, projectId)))
      .limit(1)
      // Serialize submissions per Work Item so two concurrent entries cannot both slip under Contract Qty.
      .for("update");

    if (!item) {
      throw new Error("Validasi gagal: Work Item tidak ditemukan atau berasal dari proyek yang berbeda.");
    }
    if (item.status === "on_hold") {
      throw new Error(`Work Item [${item.itemCode}] sedang On Hold dan tidak menerima pengajuan progress.`);
    }

    const totals = await tx
      .select({
        status: progressEntries.status,
        qty: sql<number>`coalesce(sum(${progressEntries.qtyThisPeriod}), 0)::float8`,
      })
      .from(progressEntries)
      .where(
        and(
          eq(progressEntries.workItemId, item.id),
          inArray(progressEntries.status, ["approved", "submitted", "draft"])
        )
      )
      .groupBy(progressEntries.status);
    const approvedQty = totals.find((t) => t.status === "approved")?.qty ?? 0;
    const pendingQty = totals.filter((t) => t.status !== "approved").reduce((sum, t) => sum + t.qty, 0);

    const overrun = evaluateOverrun({
      contractQty: item.contractQty,
      approvedQty,
      pendingQty,
      qtyThisPeriod: input.qtyThisPeriod,
      policy: overrunPolicy,
      classification: input.overrunClassification,
    });
    if (overrun.status === "blocked") {
      throw new Error(
        `Pengajuan diblokir: kumulatif ${overrun.projectedQty} ${item.uom} melebihi Contract Qty ${item.contractQty} ${item.uom} (overrun ${overrun.overrunQty} ${item.uom}).`
      );
    }
    if (overrun.status === "needs_classification") {
      throw new Error(
        `Warning Overrun: kumulatif ${overrun.projectedQty} ${item.uom} melebihi Contract Qty ${item.contractQty} ${item.uom}. Pilih klasifikasi overrun.`
      );
    }
    const overrunClassification = overrun.classification;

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
        overrunClassification,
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
      summary:
        `Mengajukan progress [${item.itemCode}] ${created.qtyThisPeriod} ${item.uom} periode ${created.periodLabel}` +
        (overrun.status === "classified"
          ? ` — overrun ${overrun.overrunQty} ${item.uom} (${OVERRUN_CLASSIFICATION_LABELS[overrunClassification]})`
          : ""),
      after: {
        workItemId: item.id,
        itemCode: item.itemCode,
        periodLabel: created.periodLabel,
        entryDate: created.entryDate,
        qtyThisPeriod: created.qtyThisPeriod,
        evidenceUrl: created.evidenceUrl,
        remarks: created.remarks,
        overrunClassification: created.overrunClassification,
        projectedCumulativeQty: overrun.projectedQty,
        contractQty: item.contractQty,
        overrunQty: overrun.overrunQty,
        status: created.status,
      },
    });

    return created;
  });
}

export async function reviewProgressEntryRecord(
  projectId: string,
  entryId: string,
  actorId: string,
  input: ParsedProgressReviewInput
) {
  return getDb().transaction(async (tx) => {
    const [entry] = await tx
      .select({
        id: progressEntries.id,
        status: progressEntries.status,
        periodLabel: progressEntries.periodLabel,
        qtyThisPeriod: progressEntries.qtyThisPeriod,
        overrunClassification: progressEntries.overrunClassification,
        itemCode: workItems.itemCode,
        uom: workItems.uom,
      })
      .from(progressEntries)
      .innerJoin(workItems, eq(workItems.id, progressEntries.workItemId))
      .where(and(eq(progressEntries.id, entryId), eq(progressEntries.projectId, projectId)))
      .limit(1)
      .for("update", { of: progressEntries });

    if (!entry) {
      throw new Error("Entri progress tidak ditemukan pada proyek ini.");
    }
    if (entry.status !== "submitted") {
      throw new Error(`Entri progress [${entry.itemCode}] sudah diputuskan (status: ${entry.status}).`);
    }

    const reviewedAt = new Date();
    const [updated] = await tx
      .update(progressEntries)
      .set({
        status: input.decision,
        reviewNotes: input.reviewNotes,
        reviewedBy: actorId,
        reviewedAt,
        updatedAt: reviewedAt,
      })
      .where(eq(progressEntries.id, entry.id))
      .returning();

    const verb = input.decision === "approved" ? "Menyetujui" : "Mengembalikan";
    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: input.decision === "approved" ? "progress.approved" : "progress.returned",
      entityType: "progress_entry",
      entityId: entry.id,
      summary:
        `${verb} progress [${entry.itemCode}] ${entry.qtyThisPeriod} ${entry.uom} periode ${entry.periodLabel}` +
        (input.reviewNotes ? ` — ${input.reviewNotes}` : ""),
      before: { status: entry.status },
      after: {
        status: updated.status,
        reviewNotes: updated.reviewNotes,
        itemCode: entry.itemCode,
        qtyThisPeriod: entry.qtyThisPeriod,
        overrunClassification: entry.overrunClassification,
      },
    });

    return updated;
  });
}
