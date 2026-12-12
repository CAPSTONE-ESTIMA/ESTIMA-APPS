/**
 * Canonical Progress Engine (PRD 4.4 / SCRUM-50)
 *
 * Pure, deterministic calculation module shared across WBS, Planning & Approval,
 * Excel Integration, Dashboard, and Reports so Approved, Pending, Planned,
 * Weighted Contribution, Variance, and Overrun numbers stay 100% consistent.
 */

export type ProgressWeightBasis = "weight_factor" | "contract_qty";

export type ProgressEntryStatus = "draft" | "submitted" | "approved" | "returned";

export interface ProgressWorkItemInput {
  id: string;
  itemCode: string;
  description?: string;
  uom?: string;
  contractQty: number;
  weightFactor: number;
  plannedQtyToDate: number;
}

export interface ProgressEntryInput {
  workItemId: string;
  periodLabel: string;
  entryDate?: string;
  qtyThisPeriod: number;
  status: ProgressEntryStatus;
}

export interface WorkItemProgressResult {
  workItemId: string;
  itemCode: string;
  description: string;
  uom: string;
  contractQty: number;
  weightFactor: number;
  effectiveWeight: number;
  weightSharePercent: number;
  plannedQtyToDate: number;
  previousCumulativeApproved: number;
  thisPeriodApproved: number;
  cumulativeApproved: number;
  pendingQty: number;
  approvedProgressPercent: number;
  plannedPercent: number;
  weightedApprovedContribution: number;
  weightedPendingContribution: number;
  weightedPlannedContribution: number;
  variancePercent: number;
  isOverrun: boolean;
  isProjectedOverrun: boolean;
  overrunQty: number;
}

export interface CanonicalProgressSummary {
  weightBasis: ProgressWeightBasis;
  currentPeriodLabel: string | null;
  totalWeight: number;
  itemCount: number;
  approvedActualPercent: number;
  pendingPercent: number;
  plannedPercent: number;
  variancePercent: number;
  overrunItemCount: number;
  items: WorkItemProgressResult[];
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function resolveEffectiveWeight(
  item: ProgressWorkItemInput,
  weightBasis: ProgressWeightBasis
): number {
  const raw = weightBasis === "contract_qty" ? item.contractQty : item.weightFactor;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function detectLatestApprovedPeriod(entries: readonly ProgressEntryInput[]): string | null {
  const approved = entries.filter((e) => e.status === "approved" && e.periodLabel.trim().length > 0);
  if (approved.length === 0) return null;

  approved.sort((a, b) => {
    const dateCmp = (a.entryDate ?? "").localeCompare(b.entryDate ?? "");
    if (dateCmp !== 0) return dateCmp;
    return a.periodLabel.localeCompare(b.periodLabel);
  });

  return approved[approved.length - 1]?.periodLabel ?? null;
}

/**
 * Computes canonical project & per-work-item progress metrics strictly separating
 * Approved Actual from Pending Review (submitted/draft) and excluding returned entries.
 */
export function computeCanonicalProgress(
  workItems: readonly ProgressWorkItemInput[],
  entries: readonly ProgressEntryInput[],
  weightBasis: ProgressWeightBasis = "weight_factor",
  currentPeriodLabel?: string | null
): CanonicalProgressSummary {
  const resolvedPeriod =
    currentPeriodLabel && currentPeriodLabel.trim().length > 0
      ? currentPeriodLabel.trim()
      : detectLatestApprovedPeriod(entries);

  const entriesByItem = new Map<string, ProgressEntryInput[]>();
  for (const entry of entries) {
    const bucket = entriesByItem.get(entry.workItemId) ?? [];
    bucket.push(entry);
    entriesByItem.set(entry.workItemId, bucket);
  }

  const totalWeight = workItems.reduce(
    (sum, item) => sum + resolveEffectiveWeight(item, weightBasis),
    0
  );

  const itemResults: WorkItemProgressResult[] = workItems.map((item) => {
    const itemEntries = entriesByItem.get(item.id) ?? [];
    const contractQty = item.contractQty > 0 ? item.contractQty : 0;
    const effectiveWeight = resolveEffectiveWeight(item, weightBasis);
    const weightSharePercent = totalWeight > 0 ? round2((effectiveWeight / totalWeight) * 100) : 0;

    let previousCumulativeApproved = 0;
    let thisPeriodApproved = 0;
    let pendingQty = 0;

    for (const entry of itemEntries) {
      const qty = Number.isFinite(entry.qtyThisPeriod) ? entry.qtyThisPeriod : 0;
      if (entry.status === "approved") {
        if (resolvedPeriod && entry.periodLabel.trim() === resolvedPeriod) {
          thisPeriodApproved += qty;
        } else {
          previousCumulativeApproved += qty;
        }
      } else if (entry.status === "submitted" || entry.status === "draft") {
        pendingQty += qty;
      }
      // "returned" entries are intentionally excluded from both Approved and Pending.
    }

    previousCumulativeApproved = round2(previousCumulativeApproved);
    thisPeriodApproved = round2(thisPeriodApproved);
    const cumulativeApproved = round2(previousCumulativeApproved + thisPeriodApproved);
    pendingQty = round2(pendingQty);

    const rawApprovedPercent = contractQty > 0 ? (cumulativeApproved / contractQty) * 100 : 0;
    const approvedProgressPercent = round2(rawApprovedPercent);
    const cappedApprovedPercent = Math.min(100, Math.max(0, rawApprovedPercent));

    const rawPlannedPercent =
      contractQty > 0 ? Math.min(100, Math.max(0, (item.plannedQtyToDate / contractQty) * 100)) : 0;
    const plannedPercent = round2(rawPlannedPercent);

    const remainingBeforeCap = Math.max(0, 100 - cappedApprovedPercent);
    const rawPendingPercent =
      contractQty > 0 ? Math.min(remainingBeforeCap, Math.max(0, (pendingQty / contractQty) * 100)) : 0;

    const weightedApprovedContribution =
      totalWeight > 0 ? round2((cappedApprovedPercent * effectiveWeight) / totalWeight) : 0;
    const weightedPendingContribution =
      totalWeight > 0 ? round2((rawPendingPercent * effectiveWeight) / totalWeight) : 0;
    const weightedPlannedContribution =
      totalWeight > 0 ? round2((rawPlannedPercent * effectiveWeight) / totalWeight) : 0;

    const variancePercent = round2(approvedProgressPercent - plannedPercent);
    const isOverrun = contractQty > 0 && cumulativeApproved > contractQty;
    const isProjectedOverrun = contractQty > 0 && cumulativeApproved + pendingQty > contractQty;
    const overrunQty = isOverrun ? round2(cumulativeApproved - contractQty) : 0;

    return {
      workItemId: item.id,
      itemCode: item.itemCode,
      description: item.description ?? "",
      uom: item.uom ?? "",
      contractQty,
      weightFactor: item.weightFactor,
      effectiveWeight,
      weightSharePercent,
      plannedQtyToDate: item.plannedQtyToDate,
      previousCumulativeApproved,
      thisPeriodApproved,
      cumulativeApproved,
      pendingQty,
      approvedProgressPercent,
      plannedPercent,
      weightedApprovedContribution,
      weightedPendingContribution,
      weightedPlannedContribution,
      variancePercent,
      isOverrun,
      isProjectedOverrun,
      overrunQty,
    };
  });

  const approvedActualPercent = round2(
    itemResults.reduce((sum, item) => sum + item.weightedApprovedContribution, 0)
  );
  const pendingPercent = round2(
    itemResults.reduce((sum, item) => sum + item.weightedPendingContribution, 0)
  );
  const plannedPercent = round2(
    itemResults.reduce((sum, item) => sum + item.weightedPlannedContribution, 0)
  );
  const variancePercent = round2(approvedActualPercent - plannedPercent);
  const overrunItemCount = itemResults.filter((item) => item.isOverrun).length;

  return {
    weightBasis,
    currentPeriodLabel: resolvedPeriod,
    totalWeight: round2(totalWeight),
    itemCount: workItems.length,
    approvedActualPercent,
    pendingPercent,
    plannedPercent,
    variancePercent,
    overrunItemCount,
    items: itemResults,
  };
}
