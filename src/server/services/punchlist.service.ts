import "server-only";
import { requireProjectAccess } from "@/server/auth/authorization";
import {
  createPunchRecord,
  deletePunchRecord,
  findPunchById,
  listPunchAssigneeOptions,
  listPunchByProject,
  submitPunchReworkRecord,
  verifyPunchRecord,
  updatePunchRecord,
  updatePunchStatusRecord,
} from "@/server/repositories/punchlist.repository";
import { canSubmitRework, canVerifyPunch, punchOverdueDays, todayInTimeZone } from "@/lib/punch-rules";
import {
  punchInputSchema,
  punchReworkSchema,
  punchVerificationSchema,
  type PunchAssigneeOption,
  type PunchInput,
  type PunchReworkInput,
  type PunchVerificationInput,
  type PunchItemRecord,
  type PunchStatus,
} from "@/features/punchlist/schema";

/** Registrasi & edit temuan. Supervisor tidak di sini: ia hanya mengisi rework (SCRUM-62). */
const WRITE_ROLES = ["manager", "project_control", "planner", "inspector"] as const;

async function assertAssignee(projectId: string, assigneeUserId: string | undefined) {
  if (!assigneeUserId) return;
  const options = await listPunchAssigneeOptions(projectId);
  if (!options.some((o) => o.userId === assigneeUserId)) {
    throw new Error("PIC Supervisor harus anggota proyek dengan role Supervisor.");
  }
}

export async function listProjectPunchAssignees(projectId: string): Promise<PunchAssigneeOption[]> {
  await requireProjectAccess(projectId);
  return listPunchAssigneeOptions(projectId);
}

export async function listProjectPunchItems(projectId: string): Promise<PunchItemRecord[]> {
  await requireProjectAccess(projectId);
  const rows = await listPunchByProject(projectId);
  const today = todayInTimeZone();
  return rows.map((row) => ({
    ...row,
    overdue: punchOverdueDays(row, today) > 0,
    daysOverdue: punchOverdueDays(row, today),
    reworkSubmittedAt: row.reworkSubmittedAt?.toISOString() ?? null,
    closedAt: row.closedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function createPunchItem(projectId: string, rawInput: PunchInput) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  const parsed = punchInputSchema.parse(rawInput);
  await assertAssignee(projectId, parsed.assigneeUserId);
  return createPunchRecord(projectId, session.user.id, parsed);
}

export async function updatePunchItem(projectId: string, punchId: string, rawInput: PunchInput) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  const parsed = punchInputSchema.parse(rawInput);
  await assertAssignee(projectId, parsed.assigneeUserId);
  return updatePunchRecord(projectId, punchId, session.user.id, parsed);
}

export async function updatePunchItemStatus(
  projectId: string,
  punchId: string,
  status: PunchStatus
) {
  const { session } = await requireProjectAccess(projectId, [...WRITE_ROLES]);
  return updatePunchStatusRecord(projectId, punchId, session.user.id, status);
}

/** Supervisor mengisi catatan rework → Ready for Inspection (hanya temuan timnya). */
export async function submitPunchRework(projectId: string, punchId: string, rawInput: PunchReworkInput) {
  const { session, membership } = await requireProjectAccess(projectId, ["supervisor", "manager"]);
  const parsed = punchReworkSchema.parse(rawInput);
  const item = await findPunchById(projectId, punchId);
  if (!item) throw new Error("Punch item tidak ditemukan.");
  const guard = canSubmitRework(item, { userId: session.user.id, role: membership.role });
  if (!guard.ok) throw new Error(guard.reason);
  return submitPunchReworkRecord(projectId, punchId, session.user.id, parsed.reworkNotes, item.status);
}

/** Inspector memverifikasi: close atau kembalikan ke rework (SCRUM-63). */
export async function verifyPunchItem(projectId: string, punchId: string, rawInput: PunchVerificationInput) {
  const { session, membership } = await requireProjectAccess(projectId, ["inspector", "manager"]);
  const parsed = punchVerificationSchema.parse(rawInput);
  const item = await findPunchById(projectId, punchId);
  if (!item) throw new Error("Punch item tidak ditemukan.");
  const guard = canVerifyPunch(item, { role: membership.role }, parsed.outcome, parsed.notes);
  if (!guard.ok) throw new Error(guard.reason);
  return verifyPunchRecord(projectId, punchId, session.user.id, parsed.outcome, parsed.notes, item.status);
}

export async function deletePunchItem(projectId: string, punchId: string) {
  const { session } = await requireProjectAccess(projectId, ["manager"]);
  return deletePunchRecord(projectId, punchId, session.user.id);
}
