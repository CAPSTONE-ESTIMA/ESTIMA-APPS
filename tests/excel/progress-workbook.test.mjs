import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ExcelJS from "exceljs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const load = (file) => import(pathToFileURL(path.join(repoRoot, "src", "lib", file)).href);
const { itemPeriodQuantities, isProgressReportTemplate } = await load("progress-report.ts");
const { buildProgressWorkbook } = await load("progress-workbook.ts");
const { computeCanonicalProgress } = await load("progress-engine.ts");
const { buildSampleRows, buildSampleWorkbook, PROJECT_SHELL_PRESET } = await load("progress-sample-workbook.ts");

const entry = (workItemId, entryDate, qtyThisPeriod, status = "approved") => ({
  workItemId, entryDate, qtyThisPeriod, status, periodLabel: "W01-2026",
});

const workItems = [
  { id: "a", itemCode: "WI-A", contractQty: 120, weightFactor: 7, plannedQtyToDate: 90 },
  { id: "b", itemCode: "WI-B", contractQty: 33, weightFactor: 2, plannedQtyToDate: 40 },
  { id: "c", itemCode: "WI-C", contractQty: 50, weightFactor: 4, plannedQtyToDate: 0 },
];
const entries = [
  entry("a", "2026-01-01", 10.1),
  entry("a", "2026-01-08", 20.2),
  entry("a", "2026-01-09", 5, "submitted"),
  entry("a", "2026-01-09", 99, "returned"),
  entry("b", "2026-01-08", 36),
  entry("b", "2026-01-09", 4, "submitted"),
  entry("c", "2026-01-14", 7, "draft"),
  entry("c", "2026-01-15", 50),
];

function model(overrides = {}) {
  const items = workItems.map((w) => ({
    itemCode: w.itemCode, wbs: "WP-1", equipmentOrTag: "", description: w.itemCode, uom: "m2",
    contractQty: w.contractQty, weight: w.weightFactor, plannedQty: w.plannedQtyToDate,
  }));
  return {
    project: { code: "P", name: "Proyek", client: "Client", contract: "", location: "" },
    weightBasisLabel: "Weight Factor", asOf: "2026-01-14", items,
    quantitySheets: [], weighted: null, entries: null, includeSummary: false, ...overrides,
  };
}

test("quantities split approved per bucket and keep pending and returned out", () => {
  const days = Array.from({ length: 7 }, (_, i) => `2026-01-${String(8 + i).padStart(2, "0")}`);
  const q = itemPeriodQuantities(["a", "b", "c"], entries, days.map((d) => ({ start: d, end: d })));
  assert.deepEqual(q.get("a"), { buckets: [20.2, 0, 0, 0, 0, 0, 0], previousApproved: 10.1, pending: 5 });
  // Entri sesudah akhir periode tidak ikut; draft dihitung sebagai pending.
  assert.deepEqual(q.get("c"), { buckets: [0, 0, 0, 0, 0, 0, 0], previousApproved: 0, pending: 7 });
});

test("weighted sheet totals equal the canonical progress engine used by the dashboard", () => {
  const upTo = entries.filter((e) => e.entryDate <= "2026-01-14");
  const q = itemPeriodQuantities(["a", "b", "c"], upTo, [{ start: "0000-01-01", end: "2026-01-14" }]);
  const wb = buildProgressWorkbook(
    model({ weighted: ["a", "b", "c"].map((id) => ({ approvedQty: q.get(id).buckets[0], pendingQty: q.get(id).pending })), includeSummary: true })
  );
  const engine = computeCanonicalProgress(workItems, upTo, "weight_factor");
  const ws = wb.getWorksheet("Weighted Progress");
  const total = 10 + workItems.length;
  const percent = (cell) => Math.round(ws.getCell(`${cell}${total}`).result * 10_000) / 100;
  assert.equal(percent("L"), engine.approvedActualPercent);
  assert.equal(percent("I"), engine.plannedPercent);
  assert.equal(percent("P"), engine.pendingPercent);
  assert.equal(wb.worksheets[0].name, "Ringkasan");
  assert.equal(wb.getWorksheet("Ringkasan").getCell("B10").result, ws.getCell(`L${total}`).result);
});

test("quantity sheet has separate approved and pending columns and flags overruns", () => {
  const wb = buildProgressWorkbook(
    model({
      quantitySheets: [{
        name: "W-2 Quantity", title: "W-2", periodText: "", bucketLabels: [{ label: "D-1", date: "08/01" }, { label: "D-2", date: "09/01" }],
        rows: [
          { previousApproved: 10.1, buckets: [20.2, 0], pending: 5 },
          { previousApproved: 0, buckets: [36, 0], pending: 4 },
          { previousApproved: 0, buckets: [0, 0], pending: 0 },
        ],
      }],
    })
  );
  const ws = wb.getWorksheet("W-2 Quantity");
  const header = ws.getRow(8).values.slice(1);
  assert.ok(header.includes("APPROVED") && header.includes("PENDING"));
  assert.equal(ws.getCell("L10").result, 30.3); // kumulatif approved, tanpa pending
  assert.equal(ws.getCell("O10").value, 5);
  assert.equal(ws.getCell("Q11").result, "OVERRUN");
  assert.equal(ws.getCell("Q10").result, "");
});

test("template names are validated", () => {
  assert.ok(isProgressReportTemplate("full"));
  assert.ok(!isProgressReportTemplate("yearly"));
});

test("sample workbook only has importable rows in the Project Shell layout", async () => {
  const base = { equipmentOrTag: null, description: "Item", uom: "m2", status: "active" };
  const rows = buildSampleRows(
    [
      { ...base, itemCode: "OK", contractQty: 200, recordedQty: 20 },
      { ...base, itemCode: "NEARLY", contractQty: 100, recordedQty: 99.5 },
      { ...base, itemCode: "FULL", contractQty: 100, recordedQty: 100 },
      { ...base, itemCode: "OVER", contractQty: 100, recordedQty: 105 },
      { ...base, itemCode: "HOLD", contractQty: 100, recordedQty: 0, status: "on_hold" },
    ],
    "2026-12-23"
  );
  assert.deepEqual(rows.map((r) => [r.workItemCode, r.qtyDone]), [["OK", 10], ["NEARLY", 0.5]]);

  const reread = new ExcelJS.Workbook();
  await reread.xlsx.load(await buildSampleWorkbook("P", rows).xlsx.writeBuffer());
  const ws = reread.getWorksheet(PROJECT_SHELL_PRESET.sheetName);
  assert.deepEqual(ws.getRow(PROJECT_SHELL_PRESET.headerRow).values.slice(1), Object.values(PROJECT_SHELL_PRESET.columns));
  assert.equal(ws.getRow(PROJECT_SHELL_PRESET.dataStartRow).getCell(1).value, "OK");
  assert.equal(ws.getRow(PROJECT_SHELL_PRESET.dataStartRow).getCell(7).value, "2026-12-23");
});
