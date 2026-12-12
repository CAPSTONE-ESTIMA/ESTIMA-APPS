import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createProgressEntryRecord,
  findProjectConfiguration,
  listProgressEntriesByProject,
  reviewProgressEntryRecord,
} from "@/server/repositories/progress.repository";
import { normalizeProjectConfig } from "@/features/project/schema";
import {
  PROGRESS_APPROVER_LABELS,
  PROGRESS_SUBMIT_ROLES,
  progressEntryInputSchema,
  progressReviewInputSchema,
  type ProgressEntryInput,
  type ProgressReviewInput,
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

/**
 * Approve or return a submitted entry. Only the role named by the project's calculation rule
 * (Project Control or Project Manager) may decide; approved entries flow into Approved Actual.
 */
export async function reviewProgressEntry(projectId: string, entryId: string, rawInput: ProgressReviewInput) {
  const { session, membership } = await requireProjectAccess(projectId);
  const rule = await getProjectProgressRule(projectId);
  if (membership.role !== rule.progressApproverRole) {
    throw new Error(
      `Akses ditolak. Keputusan progress pada proyek ini dipegang oleh ${PROGRESS_APPROVER_LABELS[rule.progressApproverRole]}.`
    );
  }
  const parsed = progressReviewInputSchema.parse(rawInput);
  return reviewProgressEntryRecord(projectId, entryId, session.user.id, parsed);
}
