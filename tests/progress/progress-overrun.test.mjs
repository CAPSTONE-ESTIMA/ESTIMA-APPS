import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");

const { evaluateOverrun } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "progress-overrun.ts")).href
);

const base = { contractQty: 100, approvedQty: 60, pendingQty: 20, policy: "warn_and_classify" };

test("within contract qty is ok and forces classification to none", () => {
  const r = evaluateOverrun({ ...base, qtyThisPeriod: 20, classification: "variation" });
  assert.equal(r.status, "ok");
  assert.equal(r.projectedQty, 100);
  assert.equal(r.classification, "none");
});

test("pending entries count toward the projected cumulative", () => {
  const r = evaluateOverrun({ ...base, qtyThisPeriod: 20.5 });
  assert.equal(r.status, "needs_classification");
  assert.equal(r.overrunQty, 0.5);
});

test("warn_and_classify accepts a submission once a classification is chosen", () => {
  const r = evaluateOverrun({ ...base, qtyThisPeriod: 30, classification: "approved_overrun" });
  assert.equal(r.status, "classified");
  assert.equal(r.classification, "approved_overrun");
  assert.equal(r.overrunQty, 10);
});

test("block_overrun rejects regardless of classification", () => {
  const r = evaluateOverrun({ ...base, policy: "block_overrun", qtyThisPeriod: 30, classification: "variation" });
  assert.equal(r.status, "blocked");
  assert.equal(r.projectedQty, 110);
});

test("zero contract qty never reports an overrun", () => {
  const r = evaluateOverrun({ ...base, contractQty: 0, qtyThisPeriod: 5 });
  assert.equal(r.status, "ok");
});
