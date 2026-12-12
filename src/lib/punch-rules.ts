/**
 * Punch list rules (SCRUM-61..63). Pure module so it can be unit-tested with node --test.
 */

export const PROJECT_TIME_ZONE = "Asia/Jakarta";

/** Today's date (YYYY-MM-DD) in the project time zone, so "overdue" flips at local midnight. */
export function todayInTimeZone(now: Date = new Date(), timeZone: string = PROJECT_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Strict YYYY-MM-DD that is also a real calendar date (no 2025-02-30). */
export function isIsoDate(value: string | null | undefined): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Days past the due date for an item that is not closed yet; 0 when on time or closed. */
export function punchOverdueDays(item: { dueDate: string; status: string }, today: string): number {
  if (item.status === "closed" || !isIsoDate(item.dueDate) || !isIsoDate(today)) return 0;
  const diff = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${item.dueDate}T00:00:00Z`)) / 86_400_000;
  return diff > 0 ? Math.round(diff) : 0;
}

/** Temuan yang melewati due date otomatis ditandai overdue (SCRUM-61). */
export function isPunchOverdue(item: { dueDate: string; status: string }, today: string): boolean {
  return punchOverdueDays(item, today) > 0;
}

/** Statuses from which the assigned Supervisor may submit rework for verification (SCRUM-62). */
export const REWORK_SUBMITTABLE_STATUSES = ["open", "assigned", "rework", "rejected", "re_inspection"] as const;

export type PunchGuard = { ok: true } | { ok: false; reason: string };

/**
 * Supervisor mengisi catatan rework → status "Ready for Inspection".
 * Hanya temuan yang ditugaskan ke Supervisor tsb (assignee) yang boleh di-update;
 * Project Manager boleh mewakili.
 */
export function canSubmitRework(
  item: { status: string; assigneeUserId: string | null },
  actor: { userId: string; role: string }
): PunchGuard {
  if (actor.role !== "supervisor" && actor.role !== "manager") {
    return { ok: false, reason: "Hanya Supervisor yang ditugaskan yang dapat mengisi rework." };
  }
  if (actor.role === "supervisor" && item.assigneeUserId !== actor.userId) {
    return { ok: false, reason: "Temuan ini tidak ditugaskan ke tim Anda." };
  }
  if (!(REWORK_SUBMITTABLE_STATUSES as readonly string[]).includes(item.status)) {
    return { ok: false, reason: "Temuan ini sudah menunggu verifikasi atau sudah closed." };
  }
  return { ok: true };
}
