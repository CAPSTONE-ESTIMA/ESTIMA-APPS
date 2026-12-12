import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const { INSULATION_STAGES, summarizeInsulationStages, stageStep, stageDirection } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "insulation-stages.ts")).href
);

test("there are exactly 8 stages from not_started to completed", () => {
  assert.equal(INSULATION_STAGES.length, 8);
  assert.equal(INSULATION_STAGES[0], "not_started");
  assert.equal(INSULATION_STAGES[7], "completed");
  assert.equal(stageStep("completed"), 8);
});

test("summary counts every stage, including empty ones, and ignores unknown values", () => {
  const s = summarizeInsulationStages([
    { status: "not_started" },
    { status: "completed" },
    { status: "completed" },
    { status: "qc_inspection" },
    { status: "bogus" },
  ]);
  assert.equal(s.total, 4);
  assert.equal(s.counts.completed, 2);
  assert.equal(s.counts.surface_ready, 0);
  assert.equal(s.percents.completed, 50);
  assert.equal(Object.keys(s.counts).length, 8);
});

test("empty list gives zero percents", () => {
  const s = summarizeInsulationStages([]);
  assert.equal(s.total, 0);
  assert.equal(s.percents.not_started, 0);
});

test("stage direction flags rework moves", () => {
  assert.equal(stageDirection("surface_ready", "insulation_installed"), "forward");
  assert.equal(stageDirection("qc_inspection", "cladding_installed"), "backward");
  assert.equal(stageDirection("punch_list", "punch_list"), "same");
});
