import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { excelImportProfiles } from "@/server/db/schema";
import { writeAuditEvent } from "@/server/services/audit.service";
import type { ParsedExcelImportProfileInput } from "@/features/excel/schema";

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
