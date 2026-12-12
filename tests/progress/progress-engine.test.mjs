import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");

const engineModule = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "progress-engine.ts")).href
);
const { computeCanonicalProgress } = engineModule;

test("separates previous/thisPeriod approved, pending, returned, and computes weighted metrics (weight_factor)", () => {
  const workItems = [
    {
      id: "wi-1",
      itemCode: "WI-SCF-001",
      description: "Scaffolding Tower A",
      uom: "m3",
      contractQty: 100,
      weightFactor: 3,
      plannedQtyToDate: 60,
    },
    {
      id: "wi-2",
      itemCode: "WI-INS-001",
      description: "Insulation Pipe Line 4in",
      uom: "m2",
      contractQty: 200,
      weightFactor: 1,
      plannedQtyToDate: 100,
    },
  ];

  const entries = [
    // wi-1: 30 previous approved + 20 this period approved = 50 (50% approved), 15 pending, 10 returned (ignored)
    { workItemId: "wi-1", periodLabel: "2026-W01", entryDate: "2026-01-07", qtyThisPeriod: 30, status: "approved" },
    { workItemId: "wi-1", periodLabel: "2026-W02", entryDate: "2026-01-14", qtyThisPeriod: 20, status: "approved" },
    { workItemId: "wi-1", periodLabel: "2026-W02", entryDate: "2026-01-15", qtyThisPeriod: 15, status: "submitted" },
    { workItemId: "wi-1", periodLabel: "2026-W02", entryDate: "2026-01-15", qtyThisPeriod: 10, status: "returned" },
    // wi-2: 100 approved in W02 = 50% approved, 0 pending
    { workItemId: "wi-2", periodLabel: "2026-W02", entryDate: "2026-01-14", qtyThisPeriod: 100, status: "approved" },
  ];

  const summary = computeCanonicalProgress(workItems, entries, "weight_factor", "2026-W02");

  assert.equal(summary.weightBasis, "weight_factor");
  assert.equal(summary.currentPeriodLabel, "2026-W02");
  assert.equal(summary.totalWeight, 4);
  assert.equal(summary.overrunItemCount, 0);

  const wi1 = summary.items[0];
  assert.equal(wi1.previousCumulativeApproved, 30);
  assert.equal(wi1.thisPeriodApproved, 20);
  assert.equal(wi1.cumulativeApproved, 50);
  assert.equal(wi1.pendingQty, 15);
  assert.equal(wi1.approvedProgressPercent, 50);
  assert.equal(wi1.plannedPercent, 60);
  assert.equal(wi1.variancePercent, -10);
  assert.equal(wi1.weightedApprovedContribution, 37.5); // 50% * (3/4)
  assert.equal(wi1.isOverrun, false);

  const wi2 = summary.items[1];
  assert.equal(wi2.previousCumulativeApproved, 0);
  assert.equal(wi2.thisPeriodApproved, 100);
  assert.equal(wi2.cumulativeApproved, 100);
  assert.equal(wi2.weightedApprovedContribution, 12.5); // 50% * (1/4)

  // Overall: 37.5 + 12.5 = 50.0% approved; planned = 60*(3/4) + 50*(1/4) = 57.5%; variance = -7.5%
  assert.equal(summary.approvedActualPercent, 50);
  assert.equal(summary.plannedPercent, 57.5);
  assert.equal(summary.variancePercent, -7.5);
  assert.equal(summary.pendingPercent, 11.25); // 15% * (3/4)
});

test("switches weighting cleanly when project calculation rule uses contract_qty", () => {
  const workItems = [
    { id: "wi-1", itemCode: "WI-1", contractQty: 100, weightFactor: 9, plannedQtyToDate: 100 },
    { id: "wi-2", itemCode: "WI-2", contractQty: 300, weightFactor: 1, plannedQtyToDate: 300 },
  ];

  const entries = [
    { workItemId: "wi-1", periodLabel: "2026-W01", entryDate: "2026-01-07", qtyThisPeriod: 100, status: "approved" },
    { workItemId: "wi-2", periodLabel: "2026-W01", entryDate: "2026-01-07", qtyThisPeriod: 0, status: "approved" },
  ];

  const byWeightFactor = computeCanonicalProgress(workItems, entries, "weight_factor");
  const byContractQty = computeCanonicalProgress(workItems, entries, "contract_qty");

  // Under weight_factor: wi-1 carries 9/10 = 90%
  assert.equal(byWeightFactor.approvedActualPercent, 90);
  // Under contract_qty: wi-1 carries 100/400 = 25%
  assert.equal(byContractQty.approvedActualPercent, 25);
  assert.equal(byContractQty.items[0].weightedApprovedContribution, 25);
  assert.equal(byContractQty.totalWeight, 400);
});

test("flags isOverrun when cumulativeApproved exceeds contractQty and caps weighted contribution at 100%", () => {
  const workItems = [
    { id: "wi-1", itemCode: "WI-OVR", contractQty: 50, weightFactor: 1, plannedQtyToDate: 50 },
    { id: "wi-2", itemCode: "WI-REG", contractQty: 50, weightFactor: 1, plannedQtyToDate: 25 },
  ];

  const entries = [
    { workItemId: "wi-1", periodLabel: "2026-W01", entryDate: "2026-01-07", qtyThisPeriod: 40, status: "approved" },
    { workItemId: "wi-1", periodLabel: "2026-W02", entryDate: "2026-01-14", qtyThisPeriod: 20, status: "approved" },
  ];

  const summary = computeCanonicalProgress(workItems, entries, "weight_factor");

  assert.equal(summary.overrunItemCount, 1);
  assert.equal(summary.items[0].cumulativeApproved, 60);
  assert.equal(summary.items[0].approvedProgressPercent, 120);
  assert.equal(summary.items[0].isOverrun, true);
  assert.equal(summary.items[0].overrunQty, 10);
  // Weighted contribution is capped at 100% of item's weight share (50%)
  assert.equal(summary.items[0].weightedApprovedContribution, 50);
  assert.equal(summary.approvedActualPercent, 50);
});

test("handles empty work items gracefully without NaN", () => {
  const summary = computeCanonicalProgress([], [], "weight_factor");
  assert.equal(summary.itemCount, 0);
  assert.equal(summary.approvedActualPercent, 0);
  assert.equal(summary.pendingPercent, 0);
  assert.equal(summary.plannedPercent, 0);
  assert.equal(summary.variancePercent, 0);
  assert.equal(summary.overrunItemCount, 0);
  assert.deepEqual(summary.items, []);
});
