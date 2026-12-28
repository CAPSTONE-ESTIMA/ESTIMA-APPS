import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  excelImportBatches,
  excelImportProfiles,
  progressEntries,
  projects,
  user,
  workItems,
} from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import { normalizeProjectConfig } from "@/features/project/schema";
import {
  prepareAtomicBatchCommitPlan,
  type ExcelOverrunClassification,
} from "@/lib/excel-validation";
import type {
  ParsedExcelCommitBatchInput,
  ParsedExcelImportProfileInput,
} from "@/features/excel/schema";

export async function listExcelProfilesByProject(projectId: string) {
  return getDb()
    .select()
    .from(excelImportProfiles)
    .where(eq(excelImportProfiles.projectId, projectId))
    .orderBy(desc(excelImportProfiles.updatedAt), desc(excelImportProfiles.createdAt));
}

export async function createExcelProfileRecord(
  projectId: string,
  actorId: string,
  input: ParsedExcelImportProfileInput
) {
  return getDb().transaction(async (tx) => {
    const [created] = await tx
      .insert(excelImportProfiles)
      .values({
        projectId,
        name: input.name,
        version: input.version,
        sheetName: input.sheetName,
        headerRow: input.headerRow,
        dataStartRow: input.dataStartRow,
        dateFormat: input.dateFormat,
        columnMapping: { ...input.columnMapping, layout: input.layout },
        createdBy: actorId,
      })
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "excel_profile.created",
      entityType: "excel_import_profile",
      entityId: created.id,
      summary: `Membuat Excel Import Profile "${created.name}" (${created.version}) · sheet ${created.sheetName}`,
      after: {
        name: created.name,
        version: created.version,
        sheetName: created.sheetName,
        headerRow: created.headerRow,
        dataStartRow: created.dataStartRow,
        dateFormat: created.dateFormat,
        columnMapping: created.columnMapping,
      },
    });

    return created;
  });
}

export async function updateExcelProfileRecord(
  projectId: string,
  profileId: string,
  actorId: string,
  input: ParsedExcelImportProfileInput
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(excelImportProfiles)
      .where(
        and(eq(excelImportProfiles.id, profileId), eq(excelImportProfiles.projectId, projectId))
      )
      .limit(1);

    if (!existing) {
      throw new Error("Import Profile tidak ditemukan pada proyek ini.");
    }

    const [updated] = await tx
      .update(excelImportProfiles)
      .set({
        name: input.name,
        version: input.version,
        sheetName: input.sheetName,
        headerRow: input.headerRow,
        dataStartRow: input.dataStartRow,
        dateFormat: input.dateFormat,
        columnMapping: { ...input.columnMapping, layout: input.layout },
        updatedAt: new Date(),
      })
      .where(
        and(eq(excelImportProfiles.id, profileId), eq(excelImportProfiles.projectId, projectId))
      )
      .returning();

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "excel_profile.updated",
      entityType: "excel_import_profile",
      entityId: updated.id,
      before: {
        name: existing.name,
        version: existing.version,
        sheetName: existing.sheetName,
        headerRow: existing.headerRow,
        dataStartRow: existing.dataStartRow,
        dateFormat: existing.dateFormat,
        columnMapping: existing.columnMapping,
      },
      after: {
        name: updated.name,
        version: updated.version,
        sheetName: updated.sheetName,
        headerRow: updated.headerRow,
        dataStartRow: updated.dataStartRow,
        dateFormat: updated.dateFormat,
        columnMapping: updated.columnMapping,
      },
    });

    return updated;
  });
}

export async function deleteExcelProfileRecord(
  projectId: string,
  profileId: string,
  actorId: string
) {
  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(excelImportProfiles)
      .where(
        and(eq(excelImportProfiles.id, profileId), eq(excelImportProfiles.projectId, projectId))
      )
      .limit(1);

    if (!existing) {
      throw new Error("Import Profile tidak ditemukan pada proyek ini.");
    }

    await tx
      .delete(excelImportProfiles)
      .where(
        and(eq(excelImportProfiles.id, profileId), eq(excelImportProfiles.projectId, projectId))
      );

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "excel_profile.deleted",
      entityType: "excel_import_profile",
      entityId: existing.id,
      summary: `Menghapus Excel Import Profile "${existing.name}" (${existing.version})`,
      before: {
        name: existing.name,
        version: existing.version,
        sheetName: existing.sheetName,
        headerRow: existing.headerRow,
        dataStartRow: existing.dataStartRow,
        dateFormat: existing.dateFormat,
        columnMapping: existing.columnMapping,
      },
    });

    return existing;
  });
}

export async function listExcelBatchesByProject(projectId: string) {
  return getDb()
    .select({
      id: excelImportBatches.id,
      projectId: excelImportBatches.projectId,
      profileId: excelImportBatches.profileId,
      profileName: excelImportBatches.profileName,
      periodLabel: excelImportBatches.periodLabel,
      fileName: excelImportBatches.fileName,
      checksumSha256: excelImportBatches.checksumSha256,
      totalRows: excelImportBatches.totalRows,
      validRows: excelImportBatches.validRows,
      warningRows: excelImportBatches.warningRows,
      rejectedRows: excelImportBatches.rejectedRows,
      status: excelImportBatches.status,
      uploadedByName: user.name,
      committedAt: excelImportBatches.committedAt,
    })
    .from(excelImportBatches)
    .leftJoin(user, eq(user.id, excelImportBatches.uploadedBy))
    .where(eq(excelImportBatches.projectId, projectId))
    .orderBy(desc(excelImportBatches.committedAt));
}

/**
 * Stage 5 Atomic Excel Import Commit (SCRUM-74):
 * Executes within a single PostgreSQL transaction:
 * 1. Locks project Work Items & computes live cumulative quantities.
 * 2. Re-validates all staged rows on the server; if ANY single row fails, aborts entire batch (0 partial commit).
 * 3. Inserts 1 batch row into `excel_import_batches`.
 * 4. Inserts all rows into `progress_entries` with status `"submitted"` (never auto-approved).
 * 5. Records `excel_import.committed` event into `audit_logs`.
 */
export async function commitExcelImportBatchRecord(
  projectId: string,
  actorId: string,
  input: ParsedExcelCommitBatchInput
) {
  return getDb().transaction(async (tx) => {
    const [projRow] = await tx
      .select({ configuration: projects.configuration })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!projRow) {
      throw new Error("Proyek tidak ditemukan.");
    }

    const overrunPolicy = normalizeProjectConfig(projRow.configuration).calculationRule
      .overrunPolicy;

    let resolvedProfileId: string | null = null;
    if (input.profileId) {
      const [prof] = await tx
        .select({ id: excelImportProfiles.id })
        .from(excelImportProfiles)
        .where(
          and(
            eq(excelImportProfiles.id, input.profileId),
            eq(excelImportProfiles.projectId, projectId)
          )
        )
        .limit(1);
      resolvedProfileId = prof?.id ?? null;
    }

    // Lock all project Work Items so concurrent progress submissions cannot violate Contract Qty
    const projectWorkItems = await tx
      .select({
        id: workItems.id,
        itemCode: workItems.itemCode,
        description: workItems.description,
        uom: workItems.uom,
        contractQty: workItems.contractQty,
        status: workItems.status,
      })
      .from(workItems)
      .where(eq(workItems.projectId, projectId))
      .for("update");

    const liveTotals =
      projectWorkItems.length > 0
        ? await tx
            .select({
              workItemId: progressEntries.workItemId,
              status: progressEntries.status,
              qty: sql<number>`coalesce(sum(${progressEntries.qtyThisPeriod}), 0)::float8`,
            })
            .from(progressEntries)
            .where(
              and(
                eq(progressEntries.projectId, projectId),
                inArray(progressEntries.status, ["approved", "submitted", "draft"])
              )
            )
            .groupBy(progressEntries.workItemId, progressEntries.status)
        : [];

    const approvedMap = new Map<string, number>();
    const pendingMap = new Map<string, number>();
    for (const t of liveTotals) {
      if (t.status === "approved") {
        approvedMap.set(t.workItemId, (approvedMap.get(t.workItemId) ?? 0) + t.qty);
      } else {
        pendingMap.set(t.workItemId, (pendingMap.get(t.workItemId) ?? 0) + t.qty);
      }
    }

    const workItemBaselines = projectWorkItems.map((w) => ({
      id: w.id,
      itemCode: w.itemCode,
      description: w.description,
      uom: w.uom,
      contractQty: w.contractQty,
      status: w.status,
      existingApprovedQty: approvedMap.get(w.id) ?? 0,
      existingPendingQty: pendingMap.get(w.id) ?? 0,
    }));

    const classificationsByRow: Record<number, ExcelOverrunClassification> = {};
    for (const r of input.rows) {
      classificationsByRow[r.rowNumber] = r.overrunClassification ?? "none";
    }

    // Throws and rolls back the entire transaction if even 1 row is invalid or unclassified
    const plan = prepareAtomicBatchCommitPlan(input.rows, workItemBaselines, {
      periodLabel: input.periodLabel,
      evidenceUrl: input.evidenceUrl,
      overrunPolicy,
      classificationsByRow,
    });

    const [createdBatch] = await tx
      .insert(excelImportBatches)
      .values({
        projectId,
        profileId: resolvedProfileId,
        profileName: input.profileName,
        periodLabel: input.periodLabel,
        fileName: input.fileName,
        checksumSha256: input.checksumSha256.toLowerCase(),
        totalRows: plan.summary.totalRows,
        validRows: plan.summary.validCount,
        warningRows: plan.summary.warningCount,
        rejectedRows: 0,
        status: "committed",
        uploadedBy: actorId,
      })
      .returning();

    const insertedEntries = await tx
      .insert(progressEntries)
      .values(
        plan.entries.map((entry) => ({
          projectId,
          workItemId: entry.workItemId,
          periodLabel: entry.periodLabel,
          entryDate: entry.entryDate,
          qtyThisPeriod: entry.qtyThisPeriod,
          evidenceUrl: entry.evidenceUrl,
          remarks: entry.remarks,
          overrunClassification: entry.overrunClassification,
          status: "submitted" as const,
          sourceBatchId: createdBatch.id,
          createdBy: actorId,
        }))
      )
      .returning({ id: progressEntries.id, workItemId: progressEntries.workItemId });

    if (insertedEntries.length !== plan.entries.length) {
      throw new Error("Commit atomik gagal: jumlah entri progress tidak sesuai total baris batch.");
    }

    await writeAuditEvent(tx, {
      projectId,
      actorId,
      action: "excel_import.committed",
      entityType: "excel_import_batch",
      entityId: createdBatch.id,
      summary: `Commit atomik import Excel "${createdBatch.fileName}" periode ${createdBatch.periodLabel} (${insertedEntries.length} baris → submitted, SHA-256 ${createdBatch.checksumSha256.slice(0, 12)}…)`,
      after: {
        batchId: createdBatch.id,
        profileId: createdBatch.profileId,
        profileName: createdBatch.profileName,
        periodLabel: createdBatch.periodLabel,
        fileName: createdBatch.fileName,
        checksumSha256: createdBatch.checksumSha256,
        totalRows: createdBatch.totalRows,
        validRows: createdBatch.validRows,
        warningRows: createdBatch.warningRows,
        rejectedRows: createdBatch.rejectedRows,
        progressEntriesCreated: insertedEntries.length,
        progressEntryStatus: "submitted",
      },
    });

    return {
      batch: createdBatch,
      insertedCount: insertedEntries.length,
    };
  });
}
