/**
 * Overrun check for progress submissions (PRD 4.4 Approval Workflow — SCRUM-52).
 *
 * Projected cumulative = approved so far + still pending review + this submission.
 * When it exceeds Contract Qty the calculation rule decides what happens:
 *   - warn_and_classify: allowed, but the submitter must pick a classification;
 *   - block_overrun:     the submission is rejected.
 * Pure module (no imports) so it can be unit-tested with node --test.
 */

export const overrunClassificationValues = [
  "none",
  "revised_quantity",
  "variation",
  "approved_overrun",
  "measurement_adjustment",
  "correction",
] as const;

export type OverrunClassification = (typeof overrunClassificationValues)[number];

export const OVERRUN_CLASSIFICATION_LABELS: Record<OverrunClassification, string> = {
  none: "Tidak ada",
  revised_quantity: "Revised Quantity",
  variation: "Variation",
  approved_overrun: "Approved Overrun",
  measurement_adjustment: "Measurement Adjustment",
  correction: "Correction",
};

export type OverrunPolicy = "warn_and_classify" | "block_overrun";

export interface OverrunCheckInput {
  contractQty: number;
  approvedQty: number;
  pendingQty: number;
  qtyThisPeriod: number;
  policy: OverrunPolicy;
  classification?: OverrunClassification | null;
}

export type OverrunDecision =
  | { status: "ok"; projectedQty: number; overrunQty: 0; classification: "none" }
  | { status: "needs_classification"; projectedQty: number; overrunQty: number }
  | { status: "blocked"; projectedQty: number; overrunQty: number }
  | { status: "classified"; projectedQty: number; overrunQty: number; classification: Exclude<OverrunClassification, "none"> };

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function evaluateOverrun(input: OverrunCheckInput): OverrunDecision {
  const safe = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const projectedQty = round2(safe(input.approvedQty) + safe(input.pendingQty) + safe(input.qtyThisPeriod));
  const contractQty = safe(input.contractQty);
  const overrunQty = round2(projectedQty - contractQty);

  // Without a positive Contract Qty there is no baseline to overrun against.
  if (contractQty === 0 || overrunQty <= 0) {
    return { status: "ok", projectedQty, overrunQty: 0, classification: "none" };
  }
  if (input.policy === "block_overrun") {
    return { status: "blocked", projectedQty, overrunQty };
  }
  if (!input.classification || input.classification === "none") {
    return { status: "needs_classification", projectedQty, overrunQty };
  }
  return { status: "classified", projectedQty, overrunQty, classification: input.classification };
}
