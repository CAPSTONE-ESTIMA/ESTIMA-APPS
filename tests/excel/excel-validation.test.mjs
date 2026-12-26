import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..", "..");

const { validateStagedImportRows } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "excel-validation.ts")).href
);

const sampleWorkItems = [
  {
    id: "wi-1",
    itemCode: "WI-SCF-001",
    description: "Scaffolding Tower V-101",
    uom: "m2",
    contractQty: 100,
    status: "active",
    existingApprovedQty: 40,
    existingPendingQty: 10,
  },
  {
    id: "wi-2",
    itemCode: "WI-INS-001",
    description: "Thermal Insulation Pipe 4in",
    uom: "m",
    contractQty: 80,
    status: "active",
    existingApprovedQty: 0,
    existingPendingQty: 0,
  },
];

function makeRow(overrides = {}) {
  return {
    rowNumber: 2,
    workItemCode: "WI-SCF-001",
    equipmentOrTag: "V-101",
    description: "Scaffolding Tower V-101",
    contractQty: 100,
    qtyDone: 25,
    rawQtyDone: "25",
    uom: "m2",
    date: "2026-12-24",
    remarks: "Progress mingguan",
    ...overrides,
  };
}

test("marks clean rows as valid and unlocks canCommit", () => {
  const result = validateStagedImportRows([makeRow()], sampleWorkItems);
  assert.equal(result.validCount, 1);
  assert.equal(result.warningCount, 0);
  assert.equal(result.invalidCount, 0);
  assert.equal(result.canCommit, true);
  assert.deepEqual(result.commitHoldReasons, []);
});

test("flags Invalid for unknown Work Item, qty <= 0 / NaN, duplicate rows, and empty required fields", () => {
  const rows = [
    makeRow({ rowNumber: 2, workItemCode: "WI-UNKNOWN-99" }),
    makeRow({ rowNumber: 3, workItemCode: "WI-SCF-001", qtyDone: 0, rawQtyDone: "0" }),
    makeRow({ rowNumber: 4, workItemCode: "WI-INS-001", qtyDone: null, rawQtyDone: "abc" }),
    makeRow({ rowNumber: 5, workItemCode: "WI-SCF-001", qtyDone: 10, rawQtyDone: "10" }), // duplicate of row #3
    makeRow({ rowNumber: 6, workItemCode: "", qtyDone: null, rawQtyDone: "", date: "" }),
  ];

  const result = validateStagedImportRows(rows, sampleWorkItems);

  assert.equal(result.invalidCount, 5);
  assert.equal(result.canCommit, false);
  assert.ok(result.rows[0].errors.some((e) => e.code === "work_item_not_found"));
  assert.ok(result.rows[1].errors.some((e) => e.code === "invalid_qty"));
  assert.ok(result.rows[2].errors.some((e) => e.code === "invalid_qty"));
  assert.ok(result.rows[3].errors.some((e) => e.code === "duplicate_row"));
  assert.equal(
    result.rows[4].errors.filter((e) => e.code === "missing_required_field").length,
    3
  );
});

test("flags Warning for UOM mismatch without blocking commit when no overrun exists", () => {
  const rows = [makeRow({ rowNumber: 2, uom: "m3", qtyDone: 20, rawQtyDone: "20" })];
  const result = validateStagedImportRows(rows, sampleWorkItems);

  assert.equal(result.warningCount, 1);
  assert.equal(result.uomMismatchCount, 1);
  assert.equal(result.invalidCount, 0);
  assert.equal(result.canCommit, true);
  assert.equal(result.rows[0].warnings[0].code, "uom_mismatch");
});

test("holds commit on Warning Overrun until overrun classification is chosen (warn_and_classify)", () => {
  // WI-SCF-001 already has 40 approved + 10 pending = 50; adding 60 => 110 > 100 (+10 overrun)
  const rows = [makeRow({ rowNumber: 2, qtyDone: 60, rawQtyDone: "60" })];

  const unclassified = validateStagedImportRows(rows, sampleWorkItems, {
    overrunPolicy: "warn_and_classify",
  });
  assert.equal(unclassified.warningCount, 1);
  assert.equal(unclassified.overrunWarningCount, 1);
  assert.equal(unclassified.unclassifiedOverrunCount, 1);
  assert.equal(unclassified.canCommit, false);
  assert.equal(unclassified.rows[0].overrunQty, 10);

  const classified = validateStagedImportRows(rows, sampleWorkItems, {
    overrunPolicy: "warn_and_classify",
    classificationsByRow: { 2: "variation" },
  });
  assert.equal(classified.warningCount, 1);
  assert.equal(classified.unclassifiedOverrunCount, 0);
  assert.equal(classified.rows[0].isOverrunClassified, true);
  assert.equal(classified.rows[0].overrunClassification, "variation");
  assert.equal(classified.canCommit, true);
});

test("blocks overrun as Invalid when project calculation rule uses block_overrun", () => {
  const rows = [makeRow({ rowNumber: 2, qtyDone: 60, rawQtyDone: "60" })];
  const result = validateStagedImportRows(rows, sampleWorkItems, {
    overrunPolicy: "block_overrun",
    classificationsByRow: { 2: "variation" },
  });

  assert.equal(result.invalidCount, 1);
  assert.equal(result.canCommit, false);
  assert.ok(result.rows[0].errors.some((e) => e.code === "overrun_blocked"));
});
