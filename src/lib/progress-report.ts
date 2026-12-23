/**
 * Kuantitas progress per Work Item untuk ekspor laporan client (UC-16 / SCRUM-75).
 *
 * Approved dan Pending selalu dihitung terpisah: hanya entri `approved` yang masuk ke
 * kolom periode dan kumulatif, sedangkan `submitted`/`draft` hanya masuk ke Pending.
 * Pure module (no imports) so it can be unit-tested with node --test.
 */

export const progressReportTemplates = ["weekly", "monthly", "weighted", "full"] as const;
export type ProgressReportTemplate = (typeof progressReportTemplates)[number];

export function isProgressReportTemplate(value: unknown): value is ProgressReportTemplate {
  return (progressReportTemplates as readonly unknown[]).includes(value);
}

export interface ReportEntryInput {
  workItemId: string;
  entryDate: string;
  qtyThisPeriod: number;
  status: string;
}

export interface ItemPeriodQuantities {
  /** Approved qty per bucket, in the same order as the buckets passed in. */
  buckets: number[];
  /** Approved qty before the first bucket. */
  previousApproved: number;
  /** Submitted/draft qty dated up to the end of the period. */
  pending: number;
}

export interface DateBucket {
  /** Inclusive YYYY-MM-DD range. */
  start: string;
  end: string;
}

/** Rounds away binary float noise such as 0.1 + 0.2 before values reach a cell. */
export function roundQty(value: number): number {
  return Number.isFinite(value) ? Math.round((value + Number.EPSILON) * 10_000) / 10_000 : 0;
}

/** Splits every item's entries over consecutive date buckets (days of a week, weeks of a month). */
export function itemPeriodQuantities(
  itemIds: readonly string[],
  entries: readonly ReportEntryInput[],
  buckets: readonly DateBucket[]
): Map<string, ItemPeriodQuantities> {
  const result = new Map<string, ItemPeriodQuantities>(
    itemIds.map((id) => [id, { buckets: buckets.map(() => 0), previousApproved: 0, pending: 0 }])
  );
  const first = buckets[0]?.start ?? "";
  const last = buckets[buckets.length - 1]?.end ?? "";

  for (const entry of entries) {
    const target = result.get(entry.workItemId);
    if (!target || !Number.isFinite(entry.qtyThisPeriod) || entry.entryDate > last) continue;
    if (entry.status === "submitted" || entry.status === "draft") {
      target.pending += entry.qtyThisPeriod;
    } else if (entry.status === "approved") {
      const index = buckets.findIndex((b) => entry.entryDate >= b.start && entry.entryDate <= b.end);
      if (index >= 0) target.buckets[index] += entry.qtyThisPeriod;
      else if (entry.entryDate < first) target.previousApproved += entry.qtyThisPeriod;
    }
  }

  for (const row of result.values()) {
    row.buckets = row.buckets.map(roundQty);
    row.previousApproved = roundQty(row.previousApproved);
    row.pending = roundQty(row.pending);
  }
  return result;
}
