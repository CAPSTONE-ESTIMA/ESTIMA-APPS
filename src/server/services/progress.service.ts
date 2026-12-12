import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createProgressEntryRecord,
  findProjectConfiguration,
  listProgressEntriesByProject,
} from "@/server/repositories/progress.repository";
import { normalizeProjectConfig } from "@/features/project/schema";
import {
  PROGRESS_SUBMIT_ROLES,
  progressEntryInputSchema,
  type ProgressEntryInput,
  type ProgressEntryRecord,
  type ProgressRuleView,
} from "@/features/progress/schema";

export async function getProjectProgressRule(projectId: string): Promise<ProgressRuleView> {
  const configuration = await findProjectConfiguration(projectId);
  return normalizeProjectConfig(configuration).calculationRule;
}

export async function listProjectProgressEntries(projectId: string): Promise<ProgressEntryRecord[]> {
  await requireProjectAccess(projectId);
  const rows = await listProgressEntriesByProject(projectId);
  return rows.map((row) => ({
    ...row,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function submitProgressEntry(projectId: string, rawInput: ProgressEntryInput) {
  const { session } = await requireProjectAccess(projectId, [...PROGRESS_SUBMIT_ROLES]);
  const parsed = progressEntryInputSchema.parse(rawInput);
  const rule = await getProjectProgressRule(projectId);

  if (rule.requireEvidenceForProgress && !parsed.evidenceUrl) {
    throw new Error("Tautan evidence wajib diisi sesuai calculation rule proyek ini.");
  }

  return createProgressEntryRecord(projectId, session.user.id, parsed, rule.overrunPolicy);
}
