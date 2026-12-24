import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createExcelProfileRecord,
  deleteExcelProfileRecord,
  listExcelProfilesByProject,
  updateExcelProfileRecord,
} from "@/server/repositories/excel.repository";
import { findProjectByIdForUser } from "@/server/repositories/project.repository";
import {
  PROJECT_SHELL_REFERENCE_PROFILE,
  excelImportProfileInputSchema,
  isShellProject,
  normalizeColumnMapping,
  normalizeExcelLayout,
  type ExcelImportProfileInput,
  type ExcelImportProfileItem,
} from "@/features/excel/schema";

const EXCEL_WRITE_ROLES = ["manager", "project_control", "planner"] as const;

export async function listProjectExcelProfiles(
  projectId: string
): Promise<ExcelImportProfileItem[]> {
  await requireProjectAccess(projectId);
  const rows = await listExcelProfilesByProject(projectId);
  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    version: row.version,
    sheetName: row.sheetName,
    headerRow: row.headerRow,
    dataStartRow: row.dataStartRow,
    dateFormat: row.dateFormat,
    columnMapping: normalizeColumnMapping(row.columnMapping),
    layout: normalizeExcelLayout(row.columnMapping),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createExcelProfile(projectId: string, rawInput: ExcelImportProfileInput) {
  const { session } = await requireProjectAccess(projectId, [...EXCEL_WRITE_ROLES]);
  const parsed = excelImportProfileInputSchema.parse(rawInput);
  return createExcelProfileRecord(projectId, session.user.id, parsed);
}

export async function createProjectShellPresetProfile(projectId: string) {
  const { session } = await requireProjectAccess(projectId, [...EXCEL_WRITE_ROLES]);
  const project = await findProjectByIdForUser(projectId, session.user.id);
  if (!project || !isShellProject(project)) {
    throw new Error("Preset Project Shell hanya untuk proyek Shell. Buat Import Profile sendiri untuk proyek ini.");
  }
  return createExcelProfileRecord(projectId, session.user.id, PROJECT_SHELL_REFERENCE_PROFILE);
}

export async function updateExcelProfile(
  projectId: string,
  profileId: string,
  rawInput: ExcelImportProfileInput
) {
  const { session } = await requireProjectAccess(projectId, [...EXCEL_WRITE_ROLES]);
  const parsed = excelImportProfileInputSchema.parse(rawInput);
  return updateExcelProfileRecord(projectId, profileId, session.user.id, parsed);
}

export async function deleteExcelProfile(projectId: string, profileId: string) {
  const { session } = await requireProjectAccess(projectId, [...EXCEL_WRITE_ROLES]);
  return deleteExcelProfileRecord(projectId, profileId, session.user.id);
}
