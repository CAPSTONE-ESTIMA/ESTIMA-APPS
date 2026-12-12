import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ExcelJS from "exceljs";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const report = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "insulation-report.ts")).href);
const workbook = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "insulation-workbook.ts")).href);

const { parseIsoDate, reportPeriod, countReportPeriods, periodHeader, toSheetQuantity, allocationShares, rowQuantities } =
  report;
const { buildInsulationWorkbook, insulationWorkbookFilename, __test } = workbook;

const start = parseIsoDate("2025-05-01");

test("weeks are 7-day blocks and months are 4 weeks from project start", () => {
  const w1 = reportPeriod(start, "week", 1);
  assert.equal(w1.weeks[0].days[0], "2025-05-01");
  assert.equal(w1.weeks[0].days[6], "2025-05-07");
  assert.equal(periodHeader(w1), "PERIOD FROM ( MAY 01 ) TO ( MAY 07 )");
  const w5 = reportPeriod(start, "week", 5);
  assert.equal(w5.monthIndex, 2);
  assert.equal(w5.weeks[0].days[0], "2025-05-29");
  const m2 = reportPeriod(start, "month", 2);
  assert.deepEqual(m2.weeks.map((w) => w.index), [5, 6, 7, 8]);
  assert.equal(periodHeader(m2, true), "PERIOD FROM ( MAY 29 ) TO ( JUN 25 ) - 2025");
  assert.throws(() => reportPeriod(start, "week", 0), /tidak valid/);
  assert.equal(countReportPeriods(start, parseIsoDate("2025-05-15"), "week"), 3);
  assert.equal(countReportPeriods(start, parseIsoDate("2025-04-01"), "month"), 1);
});

test("quantities convert between metres and M2 using the surface factor", () => {
  assert.equal(toSheetQuantity(5, "M2", { sheetUnit: "m", factor: 0.25 }), 20);
  assert.equal(toSheetQuantity(20, "m", { sheetUnit: "m", factor: 0.25 }), 20);
  assert.equal(toSheetQuantity(4, "m", { sheetUnit: "m2", factor: 2 }), 8);
  assert.equal(toSheetQuantity(10, "m²", { sheetUnit: "m2", factor: 1 }), 10);
});

test("rows sharing a work item split progress by contract M2", () => {
  const shares = allocationShares([
    { id: "a", workItemId: "w", weight: 300 },
    { id: "b", workItemId: "w", weight: 100 },
    { id: "c", workItemId: "x", weight: 0 },
    { id: "d", workItemId: "x", weight: 0 },
  ]);
  assert.equal(shares.get("a"), 0.75);
  assert.equal(shares.get("b"), 0.25);
  assert.equal(shares.get("c"), 0.5);
});

test("only approved entries count; earlier ones become previous M2", () => {
  const rows = [{ id: "p", workItemId: "w", weight: 1, sheetUnit: "m", factor: 0.25 }];
  const result = rowQuantities(
    rows,
    [
      { workItemId: "w", entryDate: "2025-04-30", qty: 40, uom: "m", status: "approved" },
      { workItemId: "w", entryDate: "2025-05-02", qty: 10, uom: "m", status: "approved" },
      { workItemId: "w", entryDate: "2025-05-02", qty: 99, uom: "m", status: "submitted" },
      { workItemId: "w", entryDate: "2025-05-03", qty: 99, uom: "m", status: "rejected" },
      { workItemId: "w", entryDate: "2025-05-09", qty: 5, uom: "m", status: "approved" },
    ],
    "2025-05-01",
    "2025-05-07"
  );
  assert.deepEqual(result.get("p"), { daily: { "2025-05-02": 10 }, previousM2: 10 });
});

function sampleModel(type, index) {
  const period = reportPeriod(start, type, index);
  const days = period.weeks.flatMap((w) => w.days);
  return {
    project: { name: "NPK Plant", client: "PT. Client", contract: "PO-001", location: "Gresik" },
    period,
    groups: [
      {
        label: "HOT INSULATION",
        categories: [
          {
            label: "STORAGE TANK",
            rows: [
              {
                id: "t",
                code: "HC",
                tag: "T-2151/2",
                description: "Storage tank",
                itemCount: 2,
                pipeSizeInch: null,
                pipeOdMm: null,
                thicknessMm: 50,
                isPipe: false,
                multiplier: 1,
                factor: 1,
                contractM2: 488,
                totalPrice: 48_800_000,
                daily: { [days[0]]: 20, [days[1]]: 12 },
                previousM2: 100,
                remarks: "",
              },
            ],
          },
          {
            label: "PIPING and FITTING",
            rows: [
              {
                id: "p",
                code: "H",
                tag: "Line 3/4",
                description: "Pipe",
                itemCount: null,
                pipeSizeInch: "3/4",
                pipeOdMm: 20,
                thicknessMm: 30,
                isPipe: true,
                multiplier: 1,
                factor: 0.25,
                contractM2: 50,
                totalPrice: 4_880_000,
                daily: { [days[2]]: 40, [days[days.length - 1]]: 8 },
                previousM2: 0,
                remarks: "rack",
              },
            ],
          },
        ],
      },
    ],
    materials: [{ section: "A", material: "Rockwool", dimension: "50 mm", application: "Hot", remarks: "" }],
  };
}

async function roundTrip(model) {
  const wb = buildInsulationWorkbook(model);
  const buffer = await wb.xlsx.writeBuffer();
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(buffer);
  return back;
}

const formula = (cell) => (cell.value && typeof cell.value === "object" ? cell.value.formula : undefined);
const result = (cell) => (cell.value && typeof cell.value === "object" && "result" in cell.value ? cell.value.result : cell.value);

test("weekly export has spect, W-n and WP-n with live formulas and cached results", async () => {
  const model = sampleModel("week", 1);
  const wb = await roundTrip(model);
  assert.deepEqual(
    wb.worksheets.map((ws) => ws.name),
    ["spect", "W-1", "WP-1"]
  );
  const layout = __test.buildLayout(model.groups);
  const tank = layout.items[0].row;
  const pipe = layout.items[1].row;
  const w = wb.getWorksheet("W-1");
  assert.equal(w.getCell("A1").value, "Quantity Progress Sheet Insulation Work");
  assert.equal(w.getCell("A2").value, "PERIOD FROM ( MAY 01 ) TO ( MAY 07 )");
  assert.equal(formula(w.getCell(`Q${pipe}`)), `SUM(J${pipe}:P${pipe})`);
  assert.equal(formula(w.getCell(`R${pipe}`)), `ROUND(PI()*((H${pipe}+(2*I${pipe}))/1000),2)`);
  assert.equal(result(w.getCell(`R${pipe}`)), 0.25);
  assert.equal(result(w.getCell(`S${pipe}`)), 12);
  assert.equal(result(w.getCell(`S${tank}`)), 32);
  assert.equal(result(w.getCell(`S${layout.grandTotal}`)), 44);
  assert.ok(w.getCell("J9").value instanceof Date);
  assert.equal(formula(w.getCell("K9")), "J9+1");

  const wp = wb.getWorksheet("WP-1");
  assert.equal(wp.getCell("A1").value, "PT. ESTIMA REKA SAKTI");
  assert.equal(wp.getCell("A5").value, "WEEKLY QUANTITY PROGRESS");
  assert.equal(formula(wp.getCell(`K${tank}`)), `'W-1'!S${tank}`);
  assert.equal(formula(wp.getCell(`G${tank}`)), `IFERROR(ROUND(F${tank}/$F$${layout.grandTotal},6),0)`);
  assert.equal(result(wp.getCell(`G${tank}`)), 0.909091);
  assert.equal(result(wp.getCell(`L${tank}`)), 0.065574);
  assert.equal(result(wp.getCell(`N${tank}`)), 132);
  assert.equal(result(wp.getCell(`S${layout.directHeader}`)), "OK");
  assert.equal(wp.getCell(`B${layout.grandTotal}`).value, "T O T A L");
  assert.equal(wp.pageSetup.orientation, "landscape");
});

test("monthly export chains weeks, links M-n and builds MP-n", async () => {
  const model = sampleModel("month", 1);
  const wb = await roundTrip(model);
  assert.deepEqual(
    wb.worksheets.map((ws) => ws.name),
    ["spect", "W-1", "W-2", "W-3", "W-4", "M-1", "WP-1", "WP-2", "WP-3", "WP-4", "MP-1"]
  );
  const layout = __test.buildLayout(model.groups);
  const pipe = layout.items[1].row;
  assert.equal(formula(wb.getWorksheet("W-2").getCell("J9")), "'W-1'!P9+1");
  const m = wb.getWorksheet("M-1");
  assert.equal(formula(m.getCell(`M${pipe}`)), `'W-1'!S${pipe}`);
  assert.equal(result(m.getCell(`Q${pipe}`)), 12);
  assert.equal(result(m.getCell(`M${layout.check}`)), "OK");
  assert.equal(formula(wb.getWorksheet("WP-2").getCell(`H${pipe}`)), `'WP-1'!N${pipe}`);
  assert.equal(formula(wb.getWorksheet("WP-2").getCell(`K${pipe}`)), `'M-1'!N${pipe}`);
  const mp = wb.getWorksheet("MP-1");
  assert.equal(formula(mp.getCell(`K${pipe}`)), `'WP-1'!K${pipe}+'WP-2'!K${pipe}+'WP-3'!K${pipe}+'WP-4'!K${pipe}`);
  assert.equal(result(mp.getCell(`K${pipe}`)), 12);
  assert.equal(insulationWorkbookFilename("PRJ QA/1", { type: "month", index: 1 }), "M-1 Progress insulation PRJ-QA-1.xlsx");
});

test("400 rows x 4 weeks builds quickly", async () => {
  const model = sampleModel("month", 1);
  const base = model.groups[0].categories[1].rows[0];
  model.groups[0].categories[1].rows = Array.from({ length: 400 }, (_, i) => ({ ...base, id: `p${i}`, tag: `L-${i}` }));
  const t0 = Date.now();
  const buffer = await buildInsulationWorkbook(model).xlsx.writeBuffer();
  assert.ok(buffer.byteLength > 10_000);
  assert.ok(Date.now() - t0 < 15_000, `took ${Date.now() - t0} ms`);
});
