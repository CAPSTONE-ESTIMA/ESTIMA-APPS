import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const surface = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "insulation-surface.ts")).href);
const projectSchema = await import(pathToFileURL(path.join(repoRoot, "src", "features", "project", "schema.ts")).href);

const {
  DEFAULT_SURFACE_RULE,
  contractSurfaceM2,
  excelRound,
  groupInsulationRows,
  insulationRowCode,
  needsSurfaceData,
  nominalOdForPipeSize,
  parsePipeSizeInch,
  surfaceFactor,
} = surface;

const row = (equipmentCategory, pipeSizeInch, pipeOdMm, thicknessMm, quantity = 1) => ({
  equipmentCategory,
  pipeSizeInch,
  pipeOdMm,
  thicknessMm,
  quantity,
});

// Expected values are the cached results in the client file "M-1 Progress insulation.xlsx", sheet W-1.
test("pipe factor = ROUND(PI()*(OD+2*thk)/1000, 2) — matches W-1 R79..R95", () => {
  assert.equal(surfaceFactor(row("piping", '1/2 "', 15, 30)), 0.24); // R79
  assert.equal(surfaceFactor(row("piping", '3/4 "', 20, 30)), 0.25); // R80
  assert.equal(surfaceFactor(row("piping", '1 "', 25, 30)), 0.27); // R81
  assert.equal(surfaceFactor(row("piping", '4 "', 100, 50)), 0.63); // R87
  assert.equal(surfaceFactor(row("piping", '24 "', 600, 60)), 2.26); // R95
});

test("pipe total M² = qty × factor (W-1 S87: 79.111… m × 0.63 = 49.84)", () => {
  assert.equal(contractSurfaceM2(row("piping", '4"', 100, 50, 79.11111111111113)), 49.84);
});

test("fittings use 1.5× up to 6\" and 1.35× above — matches W-1 R97..R113", () => {
  assert.equal(surfaceFactor(row("fittings", '1/2 "', 15, 30)), 0.35); // R97
  assert.equal(surfaceFactor(row("fittings", '3/4 "', 20, 30)), 0.38); // R98
  assert.equal(surfaceFactor(row("fittings", '6 "', 150, 40)), 1.08); // R104 (6" still 1.5×)
  assert.equal(surfaceFactor(row("fittings", '8 "', 200, 50)), 1.27); // R106 (1.35×)
  assert.equal(surfaceFactor(row("fittings", '24 "', 600, 60)), 3.05); // R113
  assert.equal(contractSurfaceM2(row("fittings", '4"', 100, 50, 24)), 22.56); // S105
});

test("valves are 2× the equivalent pipe area per EA", () => {
  // pipe 3/4" thk 30 → π×80/1000 = 0.2513; ×2 = 0.50
  assert.equal(surfaceFactor(row("valves", '3/4"', 20, 30)), 0.5);
  assert.equal(contractSurfaceM2(row("valves", '3/4"', 20, 30, 6)), 3);
});

test("equipment rows have factor 1 (storage tank T-2151/2 = 488 m²)", () => {
  assert.equal(surfaceFactor(row("storage_tank", null, null, 70)), 1);
  assert.equal(contractSurfaceM2(row("storage_tank", null, null, 70, 488)), 488);
});

test("fitting/valve multipliers come from the project rule, not constants", () => {
  const rule = { fittingFactorSmall: 2, fittingFactorLarge: 1, fittingThresholdInch: 4, valveFactor: 3 };
  assert.equal(surfaceFactor(row("fittings", '4"', 100, 40), rule), excelRound((Math.PI * 180) / 1000 * 2, 2));
  assert.equal(surfaceFactor(row("fittings", '6"', 150, 40), rule), excelRound((Math.PI * 230) / 1000, 2));
  assert.equal(surfaceFactor(row("valves", '1"', 25, 30), rule), excelRound((Math.PI * 85) / 1000 * 3, 2));
});

test("project calculation rule defaults equal the library defaults", () => {
  const config = projectSchema.getDefaultProjectConfig();
  assert.deepEqual(config.calculationRule.insulationSurface, DEFAULT_SURFACE_RULE);
  const normalized = projectSchema.normalizeProjectConfig({
    calculationRule: { insulationSurface: { fittingFactorSmall: 1.6, valveFactor: "x" } },
  });
  assert.equal(normalized.calculationRule.insulationSurface.fittingFactorSmall, 1.6);
  assert.equal(normalized.calculationRule.insulationSurface.valveFactor, 2);
});

test("missing pipe data gives null and is flagged 'perlu dilengkapi'", () => {
  assert.equal(surfaceFactor(row("piping", '2"', null, 30)), null);
  assert.equal(contractSurfaceM2(row("piping", '2"', null, 30, 10)), null);
  assert.equal(needsSurfaceData(row("piping", "", 50, 30)), true);
  assert.equal(needsSurfaceData(row(null, null, null, 30)), true);
  assert.equal(needsSurfaceData(row("vessel", null, null, 30)), false);
  assert.equal(needsSurfaceData(row("piping", '2"', 50, 30)), false);
});

test("pipe size parser and nominal OD table", () => {
  assert.equal(parsePipeSizeInch('3/4"'), 0.75);
  assert.equal(parsePipeSizeInch('1 1/2 "'), 1.5);
  assert.equal(parsePipeSizeInch("1-1/2 in"), 1.5);
  assert.equal(parsePipeSizeInch("12"), 12);
  assert.equal(parsePipeSizeInch("abc"), null);
  assert.equal(nominalOdForPipeSize('3/4"'), 20);
  assert.equal(nominalOdForPipeSize('8"'), 200);
  assert.equal(nominalOdForPipeSize('7"'), null);
});

test("excelRound rounds half away from zero on the decimal value", () => {
  assert.equal(excelRound(0.245, 2), 0.25);
  assert.equal(excelRound(1.005, 2), 1.01);
  assert.equal(excelRound(-0.245, 2), -0.25);
});

test("grouping follows template order with M² subtotals and row codes", () => {
  const rows = [
    { insulationType: "personnel_protection", equipmentCategory: "piping", m2: 5 },
    { insulationType: "hot", equipmentCategory: "piping", m2: 2.5 },
    { insulationType: "hot", equipmentCategory: "storage_tank", m2: 488 },
    { insulationType: "hot", equipmentCategory: null, m2: null },
    { insulationType: "heat_tracing", equipmentCategory: "tubing", m2: 74 },
  ];
  const groups = groupInsulationRows(rows, (r) => r.m2);
  assert.deepEqual(groups.map((g) => g.group), ["hot", "personnel_protection", "heat_tracing"]);
  assert.deepEqual(groups[0].categories.map((c) => c.category), ["storage_tank", "piping", "other"]);
  assert.equal(groups[0].subtotalM2, 490.5);
  assert.equal(insulationRowCode("hot", "storage_tank"), "HC");
  assert.equal(insulationRowCode("hot", "piping"), "H");
  assert.equal(insulationRowCode("personnel_protection", "piping"), "PP");
});
