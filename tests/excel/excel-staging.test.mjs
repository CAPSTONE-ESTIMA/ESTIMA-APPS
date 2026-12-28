import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as XLSX from "xlsx";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// Node tidak mengenal alias "@/" dari tsconfig, sedangkan schema.ts mengimpor nilai lewat alias itu.
registerHooks({
  resolve: (specifier, context, next) =>
    next(
      specifier.startsWith("@/") ? pathToFileURL(path.join(repoRoot, "src", `${specifier.slice(2)}.ts`)).href : specifier,
      context
    ),
});
const load = (...file) => import(pathToFileURL(path.join(repoRoot, "src", ...file)).href);
const { buildSampleWorkbookForProfile, describeColumns, findMatchingSheets, inspectSpreadsheetFile, parsePeriodEnd, stageSpreadsheetFile, toSheetCode } =
  await load("lib", "excel-staging.ts");
const { PROJECT_SHELL_REFERENCE_PROFILE: SHELL, STANDARD_TEMPLATE_PROFILE: STANDARD, excelImportProfileInputSchema, isShellProject, normalizeColumnMapping, normalizeExcelLayout } =
  await load("features", "excel", "schema.ts");

const toFile = (wb, name = "progress.xlsx") => new File([XLSX.write(wb, { type: "array", bookType: "xlsx" })], name);

function workbook(sheets) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return wb;
}

/** Tiruan sheet WP-n: header dua tingkat, baris kosong, judul seksi, dan subtotal. */
const item = (no, type, description, uom, contract, qty, remarks = null) =>
  [no, type, description, uom, contract, 1000, 0.1, 5, 0.5, 0.05, qty, 0.1, 0.01, 6, 0.6, 0.06, remarks];
const wpSheet = (period, items) => [
  ["PT. ESTIMA REKA SAKTI"], ["Project"], ["Client"], ["No Contract"], ["WEEKLY QUANTITY PROGRESS"], [period], [],
  ["No", "Description", null, "Unit", "QTY CONTRACT (PO)", null, null, "PREVIOUS", null, null, "THIS PERIOD", null, null, "TO DATE", null, null, "Remarks"],
  [null, null, null, null, "TOTAL QTY", "Total", "WF", "QTY", "Progress", "WF", "QTY", "Progress", "WF", "QTY", "Progress", "WF"],
  [null, null, null, null, "( a )"], [],
  ["I", "INDIRECT COST", null, null, 1, null, null, null, null, null, 99],
  ...items,
  [null, "TOTAL", null, null, 500, null, null, null, null, null, 77],
];
const shellFile = () =>
  toFile(workbook({
    "W-41": [["daily"]],
    "WP-41": wpSheet("PERIOD FROM  APR 06 TO  APR 12 - 2026", [
      item(1, "Mobilization", null, "Lot", 1, 0.05),
      ["II.1", "HOT INSULATION", null, "M2", 300, null, null, null, null, null, 30],
      [null, "PIPING"],
      item(7, "HC", "Storage Tank", "m2", 100, -2.5, "koreksi"),
      item(8, "HC", "Filter", "m2", 100, 0),
      item(109, "HC", "Pipe and fitting", "m2", 100, 32.5),
    ]),
    "WP-42": wpSheet("PERIOD FROM  APR 27 TO  MAY 09 - 2026", [item(8, "HC", "Filter", "m2", 100, "n/a")]),
    "MP-11": [["monthly"]],
  }));

test("Shell preset reads the weekly WP sheet by position", async () => {
  const result = await stageSpreadsheetFile(shellFile(), SHELL, "WP-41");
  assert.deepEqual(result.matchingSheets, ["WP-41", "WP-42"]);
  assert.deepEqual(
    result.rows.map((r) => [r.rowNumber, r.workItemCode, r.section, r.description, r.contractQty, r.qtyDone, r.uom, r.date, r.remarks]),
    [
      [13, "INS-001", "INDIRECT COST", "Mobilization", 1, 0.05, "Lot", "2026-04-12", ""],
      [16, "INS-007", "PIPING", "HC Storage Tank", 100, -2.5, "m2", "2026-04-12", "koreksi"],
      [18, "INS-109", "PIPING", "HC Pipe and fitting", 100, 32.5, "m2", "2026-04-12", ""],
    ]
  );
  assert.deepEqual(result.skippedRows, { nonItem: 4, zeroQty: 1 });
  assert.deepEqual(result.missingFields, []);
});

test("newest matching sheet is the default and non-numeric qty stays visible", async () => {
  const result = await stageSpreadsheetFile(shellFile(), SHELL);
  assert.equal(result.sheetUsed, "WP-42");
  assert.deepEqual(result.rows.map((r) => [r.workItemCode, r.qtyDone, r.date]), [["INS-008", null, "2026-05-09"]]);
});

test("a file without the profile sheet is refused instead of reading another sheet", async () => {
  await assert.rejects(stageSpreadsheetFile(shellFile(), STANDARD), /Sheet "Progress" tidak ada.*WP-41/);
  await assert.rejects(
    stageSpreadsheetFile(toFile(workbook({ Progress: [["Kode"], ["A"]] })), STANDARD),
    /Work Item Code \("TAG NO"\) dan Qty Done \("Qty Done"\) tidak ditemukan/
  );
});

test("blank rows above the table do not shift the header, and optional columns may be missing", async () => {
  const rows = [["Judul"], [], ["TAG NO", "Qty Done", "Date"], [], ["WI-1", 4, "09/04/2026"]];
  const profile = { ...STANDARD, headerRow: 3, dataStartRow: 4 };
  const read = async (dateFormat) => stageSpreadsheetFile(toFile(workbook({ Progress: rows })), { ...profile, dateFormat });
  const dmy = await read("DD/MM/YYYY");
  assert.deepEqual(dmy.rows.map((r) => [r.rowNumber, r.workItemCode, r.qtyDone, r.date]), [[5, "WI-1", 4, "2026-04-09"]]);
  assert.ok(dmy.missingFields.includes("uom"));
  assert.equal((await read("MM/DD/YYYY")).rows[0].date, "2026-09-04");
});

test("sample workbooks can be staged again with the same profile", async () => {
  for (const profile of [STANDARD, SHELL]) {
    const result = await stageSpreadsheetFile(toFile(buildSampleWorkbookForProfile(profile, "2026-04-12")), profile);
    assert.deepEqual(result.rows.map((r) => [r.contractQty, r.qtyDone, r.uom, r.date]), [
      [120, 45, "m2", "2026-04-12"],
      [80, 30, "m2", "2026-04-12"],
    ], profile.name);
  }
});

test("sample rows use the code format each profile reads back as the WBS code", async () => {
  const cases = [[STANDARD, "WI-SCF-101"], [SHELL, "INS-007"]];
  for (const [profile, itemCode] of cases) {
    const row = { workItemCode: toSheetCode(itemCode, profile), equipmentOrTag: "", description: "Uji", contractQty: 10, qtyDone: 2, uom: "m2", date: "2026-04-12", remarks: "" };
    const result = await stageSpreadsheetFile(toFile(buildSampleWorkbookForProfile(profile, "2026-04-12", [row])), profile);
    assert.deepEqual(result.rows.map((r) => [r.workItemCode, r.qtyDone, r.rawQtyDone]), [[itemCode, 2, "2"]], profile.name);
  }
});

test("inspector labels grouped columns so users can pick them", async () => {
  const { sheets } = await inspectSpreadsheetFile(shellFile());
  const columns = describeColumns(sheets.find((s) => s.name === "WP-41").rows, 9);
  assert.equal(columns.find((c) => c.ref === "[K]").label, "THIS PERIOD › QTY");
  assert.equal(columns.find((c) => c.ref === "[H]").label, "PREVIOUS › QTY");
});

test("period text and sheet patterns", () => {
  assert.equal(parsePeriodEnd("PERIOD FROM ( APR 06 ) TO ( MAY 09 ) 2026"), "2026-05-09");
  assert.equal(parsePeriodEnd("PERIOD FROM ( APR 06 ) TO ( MAY 09 )"), null);
  assert.deepEqual(findMatchingSheets(["W-1", "WP-1", "MWP-1"], "wp-*"), ["WP-1"]);
  assert.deepEqual(findMatchingSheets(["A.B", "AxB"], "a.b"), ["A.B"]);
});

test("preset is limited to Shell projects and old profiles keep a flat layout", () => {
  assert.ok(isShellProject({ code: "PRJ-SHELL-01", name: "X", client: "Y" }));
  assert.ok(isShellProject({ code: "P1", name: "X", client: "PT Shell Indonesia" }));
  assert.ok(!isShellProject({ code: "P1", name: "Shellfish Plant", client: "Y" }));
  const stored = { ...SHELL.columnMapping, layout: SHELL.layout };
  assert.deepEqual(normalizeExcelLayout(stored), SHELL.layout);
  assert.deepEqual(normalizeColumnMapping(stored), SHELL.columnMapping);
  assert.equal(normalizeExcelLayout(STANDARD.columnMapping).itemRows, "all");
  assert.ok(excelImportProfileInputSchema.safeParse(SHELL).success);
});
