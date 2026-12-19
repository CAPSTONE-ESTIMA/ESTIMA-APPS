import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const { computeResourceCostRecap, formatIdr, COST_NOT_AVAILABLE_LABEL } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "cost-recap.ts")).href
);

const manpower = [
  { trade: "scaffolding", regularHoursTotal: 100, overtimeHoursTotal: 20 },
  { trade: "scaffolding", regularHoursTotal: 50, overtimeHoursTotal: 0 },
  { trade: "insulation", regularHoursTotal: 40, overtimeHoursTotal: 10 },
];
const materials = [
  { materialCode: "RW-50", name: "Rockwool 50mm", category: "insulation", unit: "m2", stockIssued: 30 },
  { materialCode: "TUBE-6", name: "Tube 6m", category: "scaffolding", unit: "pcs", stockIssued: 10 },
  { materialCode: "PPE", name: "Helmet", category: "ppe_tools", unit: "pcs", stockIssued: 0 },
];

test("manpower cost = manhour × hourly rate, material cost = qty issued × default valuation", () => {
  const recap = computeResourceCostRecap({
    manpower,
    materials,
    costBasis: { manpowerHourlyRate: 50_000, materialDefaultUnitRate: 20_000 },
  });
  assert.equal(recap.manpower.manhours, 220);
  assert.equal(recap.manpower.cost, 11_000_000);
  assert.equal(recap.material.qtyIssued, 40);
  assert.equal(recap.material.cost, 800_000);
  assert.equal(recap.totalCost, 11_800_000);
  assert.deepEqual(recap.missingRates, []);

  const scaff = recap.manpower.lines.find((l) => l.trade === "scaffolding");
  assert.equal(scaff.headcount, 2);
  assert.equal(scaff.manhours, 170);
  assert.equal(scaff.cost, 8_500_000);
  // material that was never issued is not part of the recap
  assert.equal(recap.material.lines.some((l) => l.materialCode === "PPE"), false);
});

test("null rate stays 'Belum tersedia' and is never treated as zero", () => {
  const recap = computeResourceCostRecap({
    manpower,
    materials,
    costBasis: { manpowerHourlyRate: null, materialDefaultUnitRate: 20_000 },
  });
  assert.equal(recap.manpower.cost, null);
  assert.ok(recap.manpower.lines.every((l) => l.cost === null));
  assert.equal(recap.material.cost, 800_000);
  assert.equal(recap.totalCost, null);
  assert.equal(recap.availableCost, 800_000);
  assert.deepEqual(recap.missingRates, ["manpower"]);
  assert.equal(formatIdr(recap.manpower.cost), COST_NOT_AVAILABLE_LABEL);
});

test("explicit zero rate is a real rate (cost 0), unlike null", () => {
  const recap = computeResourceCostRecap({
    manpower,
    materials,
    costBasis: { manpowerHourlyRate: 0, materialDefaultUnitRate: null },
  });
  assert.equal(recap.manpower.cost, 0);
  assert.equal(recap.material.cost, null);
  assert.deepEqual(recap.missingRates, ["material"]);
});

test("formatIdr renders rupiah without decimals", () => {
  assert.match(formatIdr(1_500_000), /Rp\s?1\.500\.000/);
});
