import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const metrics = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "qa-metrics.ts")).href);
const { computeQaPassRate, isOpenQaIssue, summarizeClientApproval, summarizeQaByDiscipline } = metrics;

const rec = (recordType, discipline, result, clientApproval = "pending") => ({ recordType, discipline, result, clientApproval });

test("open issue = NCR not passed, or RFI failed / re-inspection", () => {
  assert.equal(isOpenQaIssue(rec("ncr", "insulation", "pending")), true);
  assert.equal(isOpenQaIssue(rec("ncr", "insulation", "passed")), false);
  assert.equal(isOpenQaIssue(rec("inspection", "insulation", "failed")), true);
  assert.equal(isOpenQaIssue(rec("inspection", "insulation", "re_inspection")), true);
  assert.equal(isOpenQaIssue(rec("inspection", "insulation", "conditional")), false);
  assert.equal(isOpenQaIssue(rec("inspection", "insulation", "pending")), false);
});

test("register is summarised per discipline in the given order", () => {
  const summary = summarizeQaByDiscipline(
    [
      rec("inspection", "insulation", "passed"),
      rec("inspection", "insulation", "pending"),
      rec("ncr", "insulation", "pending"),
      rec("inspection", "scaffolding", "failed"),
      rec("inspection", "civil", "passed"),
    ],
    ["scaffolding", "insulation", "material"]
  );
  assert.deepEqual(
    summary.map((s) => s.discipline),
    ["scaffolding", "insulation", "material", "civil"]
  );
  assert.deepEqual(summary[1], { discipline: "insulation", passRate: 100, rfiCount: 2, ncrCount: 1, openIssues: 1, pending: 2 });
  assert.deepEqual(summary[0], { discipline: "scaffolding", passRate: 0, rfiCount: 1, ncrCount: 0, openIssues: 1, pending: 0 });
  assert.deepEqual(summary[2], { discipline: "material", passRate: null, rfiCount: 0, ncrCount: 0, openIssues: 0, pending: 0 });
});

test("pass rate = passed / evaluated RFI, pending and NCR excluded", () => {
  const rate = computeQaPassRate([
    rec("inspection", "insulation", "passed"),
    rec("inspection", "insulation", "passed"),
    rec("inspection", "insulation", "conditional"),
    rec("inspection", "insulation", "failed"),
    rec("inspection", "insulation", "re_inspection"),
    rec("inspection", "insulation", "pending"),
    rec("ncr", "insulation", "passed"),
  ]);
  assert.deepEqual(rate, { evaluated: 5, passed: 2, conditional: 1, failed: 1, reInspection: 1, rate: 40 });
  assert.equal(computeQaPassRate([rec("inspection", "x", "pending")]).rate, null);
  assert.equal(computeQaPassRate([rec("inspection", "x", "passed"), rec("inspection", "x", "passed"), rec("inspection", "x", "failed")]).rate, 66.7);
});

test("client approval summary ignores internal-only records", () => {
  const summary = summarizeClientApproval([
    rec("inspection", "x", "passed", "approved"),
    rec("inspection", "x", "passed", "approved"),
    rec("inspection", "x", "failed", "rejected"),
    rec("inspection", "x", "pending", "pending"),
    rec("ncr", "x", "pending", "na"),
  ]);
  assert.deepEqual(summary, { required: 4, approved: 2, rejected: 1, pending: 1, rate: 50 });
  assert.equal(summarizeClientApproval([rec("ncr", "x", "pending", "na")]).rate, null);
});
