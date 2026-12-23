/**
 * Workbook laporan progress Work Item (UC-16 / SCRUM-75).
 *
 * Template: Quantity Progress mingguan/bulanan, Weighted Progress, dan Full Multi-Sheet.
 * Setiap angka hasil hitung ditulis sebagai formula Excel beserta cached result, sehingga
 * tetap terbaca di preview dan dapat dihitung ulang di Excel. Approved dan Pending selalu
 * berada di kolom terpisah. Hanya bergantung pada exceljs; datanya disiapkan oleh service.
 */
import ExcelJS from "exceljs";

export interface ProgressWorkbookItem {
  itemCode: string;
  wbs: string;
  equipmentOrTag: string;
  description: string;
  uom: string;
  contractQty: number;
  /** Bobot sesuai calculation rule proyek (weight factor atau contract qty). */
  weight: number;
  plannedQty: number;
}

export interface QuantitySheetRow {
  previousApproved: number;
  buckets: number[];
  pending: number;
}

export interface QuantitySheet {
  name: string;
  title: string;
  periodText: string;
  /** Header kolom periode, mis. D-1..D-7 atau W-1..W-4, plus tanggal di baris kedua. */
  bucketLabels: { label: string; date: string }[];
  /** Sejajar dengan `items`. */
  rows: QuantitySheetRow[];
}

export interface ProgressEntryLogRow {
  entryDate: string;
  periodLabel: string;
  itemCode: string;
  uom: string;
  qty: number;
  statusLabel: string;
  isApproved: boolean;
  isPending: boolean;
  submittedBy: string;
  reviewedBy: string;
  notes: string;
}

export interface ProgressWorkbookModel {
  project: { code: string; name: string; client: string; contract: string; location: string };
  weightBasisLabel: string;
  asOf: string;
  items: ProgressWorkbookItem[];
  quantitySheets: QuantitySheet[];
  /** Kumulatif per item s.d. `asOf`, sejajar dengan `items`; null = sheet tidak dibuat. */
  weighted: { approvedQty: number; pendingQty: number }[] | null;
  entries: ProgressEntryLogRow[] | null;
  includeSummary: boolean;
}

export const WEIGHTED_SHEET = "Weighted Progress";
export const SUMMARY_SHEET = "Ringkasan";
export const ENTRIES_SHEET = "Entri Progress";

const FONT = "Arial";
const NUM = "#,##0.00";
const PCT = "0.00%";
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const HEADER = solid("FFD9E1F2");
const APPROVED = solid("FFE2EFDA");
const PENDING = solid("FFFFF2CC");
const TOTAL = solid("FFF2F2F2");
const LINE: Partial<ExcelJS.Border> = { style: "thin", color: { argb: "FF808080" } };
const BORDER = { top: LINE, left: LINE, bottom: LINE, right: LINE } as Partial<ExcelJS.Borders>;

const HEADER_ROW = 8;
const FIRST_ROW = HEADER_ROW + 2;

/** Excel ROUND: half away from zero on the 15-digit decimal value. */
function round(value: number, digits: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return (Math.sign(value) * Math.round(Number((Math.abs(value) * factor).toPrecision(15)))) / factor;
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);
const fx = (formula: string, result: number | string) => ({ formula, result }) as ExcelJS.CellFormulaValue;

function letter(n: number): string {
  let text = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) text = String.fromCharCode(65 + ((i - 1) % 26)) + text;
  return text;
}

interface CellStyle {
  numFmt?: string;
  bold?: boolean;
  fill?: ExcelJS.Fill;
  align?: Partial<ExcelJS.Alignment>;
  border?: boolean;
  size?: number;
}

function put(ws: ExcelJS.Worksheet, row: number, col: number, value: ExcelJS.CellValue, style: CellStyle = {}) {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font = { name: FONT, size: style.size ?? 9, bold: style.bold ?? false };
  if (style.numFmt) cell.numFmt = style.numFmt;
  if (style.fill) cell.fill = style.fill;
  if (style.align) cell.alignment = style.align;
  if (style.border !== false) cell.border = BORDER;
}

function addSheet(wb: ExcelJS.Workbook, name: string, widths: number[], frozenColumns = 0) {
  const ws = wb.addWorksheet(name, {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: "frozen", xSplit: frozenColumns, ySplit: HEADER_ROW + 1, showGridLines: false }],
  });
  ws.pageSetup.printTitlesRow = `${HEADER_ROW}:${HEADER_ROW + 1}`;
  widths.forEach((width, i) => (ws.getColumn(i + 1).width = width));
  return ws;
}

function writeTitle(ws: ExcelJS.Worksheet, model: ProgressWorkbookModel, title: string, subtitle: string) {
  const plain = { border: false } as const;
  put(ws, 1, 1, "PT. ESTIMA REKA SAKTI", { ...plain, bold: true, size: 12 });
  put(ws, 2, 1, title, { ...plain, bold: true, size: 14 });
  put(ws, 3, 1, `Project : ${model.project.code} - ${model.project.name}`, plain);
  put(ws, 4, 1, `Client : ${model.project.client}`, plain);
  put(ws, 5, 1, `Contract No. : ${model.project.contract || "-"}    Location : ${model.project.location || "-"}`, plain);
  put(ws, 6, 1, subtitle, { ...plain, bold: true });
}

interface HeaderCell {
  label: string;
  sub?: string;
  fill?: ExcelJS.Fill;
}

function writeHeader(ws: ExcelJS.Worksheet, cells: HeaderCell[]) {
  const align = { horizontal: "center", vertical: "middle", wrapText: true } as const;
  cells.forEach((cell, i) => {
    const style = { bold: true, fill: cell.fill ?? HEADER, align };
    put(ws, HEADER_ROW, i + 1, cell.label, style);
    put(ws, HEADER_ROW + 1, i + 1, cell.sub ?? "", style);
    if (!cell.sub) ws.mergeCells(HEADER_ROW, i + 1, HEADER_ROW + 1, i + 1);
  });
  ws.getRow(HEADER_ROW).height = 28;
}

const TEXT = { align: { vertical: "middle", wrapText: true } } as const;
const CENTER = { align: { vertical: "middle", horizontal: "center" } } as const;

function writeQuantitySheet(wb: ExcelJS.Workbook, model: ProgressWorkbookModel, sheet: QuantitySheet) {
  const n = sheet.bucketLabels.length;
  const col = {
    contract: 7,
    previous: 8,
    bucket: 9,
    period: 9 + n,
    cumulative: 10 + n,
    percent: 11 + n,
    remaining: 12 + n,
    pending: 13 + n,
    pendingPercent: 14 + n,
    note: 15 + n,
  };
  const ws = addSheet(
    wb,
    sheet.name,
    [5, 13, 13, 16, 40, 7, 11, 11, ...sheet.bucketLabels.map(() => 9), 11, 12, 10, 11, 11, 10, 14],
    3
  );
  writeTitle(ws, model, sheet.title, sheet.periodText);
  writeHeader(ws, [
    { label: "NO" },
    { label: "WBS" },
    { label: "ITEM CODE" },
    { label: "EQUIPMENT / TAG" },
    { label: "DESCRIPTION" },
    { label: "UOM" },
    { label: "CONTRACT QTY" },
    { label: "APPROVED", sub: "Previous", fill: APPROVED },
    ...sheet.bucketLabels.map((b) => ({ label: b.label, sub: b.date, fill: APPROVED })),
    { label: "APPROVED", sub: "This Period", fill: APPROVED },
    { label: "APPROVED", sub: "Cumulative", fill: APPROVED },
    { label: "APPROVED", sub: "%", fill: APPROVED },
    { label: "BALANCE", sub: "Contract - Approved" },
    { label: "PENDING", sub: "Qty", fill: PENDING },
    { label: "PENDING", sub: "%", fill: PENDING },
    { label: "REMARKS" },
  ]);

  model.items.forEach((item, i) => {
    const r = FIRST_ROW + i;
    const q = sheet.rows[i];
    const thisPeriod = round(sum(q.buckets), 4);
    const cumulative = round(q.previousApproved + thisPeriod, 4);
    const ref = (c: number) => `${letter(c)}${r}`;
    const ratio = (qty: number) => (item.contractQty > 0 ? round(qty / item.contractQty, 4) : 0);
    const ratioFormula = (c: number) => `IF(${ref(col.contract)}>0,ROUND(${ref(c)}/${ref(col.contract)},4),0)`;

    put(ws, r, 1, i + 1, CENTER);
    put(ws, r, 2, item.wbs, TEXT);
    put(ws, r, 3, item.itemCode, TEXT);
    put(ws, r, 4, item.equipmentOrTag, TEXT);
    put(ws, r, 5, item.description, TEXT);
    put(ws, r, 6, item.uom, CENTER);
    put(ws, r, col.contract, item.contractQty, { numFmt: NUM });
    put(ws, r, col.previous, q.previousApproved, { numFmt: NUM });
    q.buckets.forEach((qty, b) => put(ws, r, col.bucket + b, qty || null, { numFmt: NUM }));
    put(ws, r, col.period, fx(`SUM(${ref(col.bucket)}:${ref(col.period - 1)})`, thisPeriod), { numFmt: NUM });
    put(ws, r, col.cumulative, fx(`${ref(col.previous)}+${ref(col.period)}`, cumulative), { numFmt: NUM, bold: true });
    put(ws, r, col.percent, fx(ratioFormula(col.cumulative), ratio(cumulative)), { numFmt: PCT, bold: true });
    put(ws, r, col.remaining, fx(`${ref(col.contract)}-${ref(col.cumulative)}`, round(item.contractQty - cumulative, 4)), { numFmt: NUM });
    put(ws, r, col.pending, q.pending, { numFmt: NUM, fill: PENDING });
    put(ws, r, col.pendingPercent, fx(ratioFormula(col.pending), ratio(q.pending)), { numFmt: PCT, fill: PENDING });
    put(
      ws,
      r,
      col.note,
      fx(`IF(${ref(col.cumulative)}>${ref(col.contract)},"OVERRUN","")`, cumulative > item.contractQty ? "OVERRUN" : ""),
      CENTER
    );
  });

  const noteRow = FIRST_ROW + model.items.length + 1;
  put(
    ws,
    noteRow,
    1,
    "Approved = disetujui reviewer. Pending = diajukan dan belum diputuskan, tidak dihitung sebagai realisasi. Qty tidak dijumlahkan antarbaris karena satuannya berbeda.",
    { border: false }
  );
}

interface WeightedTotals {
  planned: number;
  approved: number;
  pending: number;
}

function writeWeightedSheet(
  wb: ExcelJS.Workbook,
  model: ProgressWorkbookModel,
  quantities: { approvedQty: number; pendingQty: number }[]
): WeightedTotals {
  const ws = addSheet(wb, WEIGHTED_SHEET, [5, 13, 40, 7, 11, 10, 9, 11, 10, 11, 11, 10, 11, 11, 11, 11], 2);
  writeTitle(ws, model, "WEIGHTED PROGRESS", `Posisi s.d. ${model.asOf}    Basis bobot : ${model.weightBasisLabel}`);
  writeHeader(ws, [
    { label: "NO" },
    { label: "ITEM CODE" },
    { label: "DESCRIPTION" },
    { label: "UOM" },
    { label: "CONTRACT QTY" },
    { label: "WEIGHT" },
    { label: "WF %" },
    { label: "PLANNED", sub: "Qty" },
    { label: "PLANNED", sub: "Weighted %" },
    { label: "APPROVED", sub: "Qty", fill: APPROVED },
    { label: "APPROVED", sub: "Progress %", fill: APPROVED },
    { label: "APPROVED", sub: "Weighted %", fill: APPROVED },
    { label: "VARIANCE", sub: "Approved - Planned" },
    { label: "PENDING", sub: "Qty", fill: PENDING },
    { label: "PENDING", sub: "Progress %", fill: PENDING },
    { label: "PENDING", sub: "Weighted %", fill: PENDING },
  ]);

  const last = FIRST_ROW + model.items.length - 1;
  const totalRow = last + 1;
  const totalWeight = sum(model.items.map((item) => item.weight));
  const totals: WeightedTotals = { planned: 0, approved: 0, pending: 0 };
  const clamp = (v: number) => Math.min(1, Math.max(0, v));

  model.items.forEach((item, i) => {
    const r = FIRST_ROW + i;
    const { approvedQty, pendingQty } = quantities[i];
    const ratio = (qty: number) => (item.contractQty > 0 ? qty / item.contractQty : 0);
    const share = totalWeight > 0 ? item.weight / totalWeight : 0;
    const planned = round(clamp(ratio(item.plannedQty)) * share, 4);
    const approved = round(clamp(ratio(approvedQty)) * share, 4);
    // Pending hanya mengisi sisa menuju 100%, sama dengan canonical progress engine.
    const pendingShare = Math.min(1 - clamp(ratio(approvedQty)), Math.max(0, ratio(pendingQty)));
    const pending = round(pendingShare * share, 4);
    totals.planned += planned;
    totals.approved += approved;
    totals.pending += pending;

    const W = `F${r}/F$${totalRow}`;
    const guard = (body: string) => `IF(AND(E${r}>0,F$${totalRow}>0),ROUND(${body},4),0)`;
    put(ws, r, 1, i + 1, CENTER);
    put(ws, r, 2, item.itemCode, TEXT);
    put(ws, r, 3, item.description, TEXT);
    put(ws, r, 4, item.uom, CENTER);
    put(ws, r, 5, item.contractQty, { numFmt: NUM });
    put(ws, r, 6, item.weight, { numFmt: NUM });
    put(ws, r, 7, fx(`IF(F$${totalRow}>0,${W},0)`, share), { numFmt: PCT });
    put(ws, r, 8, item.plannedQty, { numFmt: NUM });
    put(ws, r, 9, fx(guard(`MIN(1,MAX(0,H${r}/E${r}))*${W}`), planned), { numFmt: PCT });
    put(ws, r, 10, approvedQty, { numFmt: NUM });
    put(ws, r, 11, fx(`IF(E${r}>0,ROUND(J${r}/E${r},4),0)`, round(ratio(approvedQty), 4)), { numFmt: PCT });
    put(ws, r, 12, fx(guard(`MIN(1,MAX(0,J${r}/E${r}))*${W}`), approved), { numFmt: PCT, bold: true });
    put(ws, r, 13, fx(`L${r}-I${r}`, round(approved - planned, 4)), { numFmt: PCT });
    put(ws, r, 14, pendingQty, { numFmt: NUM, fill: PENDING });
    put(ws, r, 15, fx(`IF(E${r}>0,ROUND(N${r}/E${r},4),0)`, round(ratio(pendingQty), 4)), { numFmt: PCT, fill: PENDING });
    put(ws, r, 16, fx(guard(`MIN(1-MIN(1,MAX(0,J${r}/E${r})),MAX(0,N${r}/E${r}))*${W}`), pending), { numFmt: PCT, fill: PENDING });
  });

  totals.planned = round(totals.planned, 4);
  totals.approved = round(totals.approved, 4);
  totals.pending = round(totals.pending, 4);
  const total = (c: number, result: number, numFmt: string) =>
    put(ws, totalRow, c, fx(`SUM(${letter(c)}${FIRST_ROW}:${letter(c)}${last})`, result), { numFmt, bold: true, fill: TOTAL });
  for (let c = 1; c <= 16; c += 1) put(ws, totalRow, c, null, { fill: TOTAL });
  put(ws, totalRow, 3, "TOTAL PROYEK", { bold: true, fill: TOTAL });
  total(6, round(totalWeight, 4), NUM);
  total(7, totalWeight > 0 ? 1 : 0, PCT);
  total(9, totals.planned, PCT);
  total(12, totals.approved, PCT);
  put(ws, totalRow, 13, fx(`L${totalRow}-I${totalRow}`, round(totals.approved - totals.planned, 4)), { numFmt: PCT, bold: true, fill: TOTAL });
  total(16, totals.pending, PCT);
  put(
    ws,
    totalRow + 2,
    1,
    "Planned memakai target Work Item yang berlaku saat file dibuat. Progress di atas 100% dibatasi 100% pada kolom Weighted.",
    { border: false }
  );
  return totals;
}

function writeSummarySheet(ws: ExcelJS.Worksheet, model: ProgressWorkbookModel, totals: WeightedTotals) {
  writeTitle(ws, model, "RINGKASAN PROGRESS PROYEK", `Posisi s.d. ${model.asOf}`);
  writeHeader(ws, [{ label: "INDIKATOR" }, { label: "NILAI" }, { label: "KETERANGAN" }]);
  const totalRow = FIRST_ROW + model.items.length;
  const from = (c: string) => `'${WEIGHTED_SHEET}'!${c}${totalRow}`;
  const rows: [string, ExcelJS.CellValue, string, string, ExcelJS.Fill?][] = [
    ["Approved Actual", fx(from("L"), totals.approved), PCT, "Bobot tertimbang dari entri yang sudah disetujui", APPROVED],
    ["Planned", fx(from("I"), totals.planned), PCT, "Target Work Item s.d. saat ini"],
    ["Variance", fx(from("M"), round(totals.approved - totals.planned, 4)), PCT, "Approved Actual - Planned"],
    ["Pending Review", fx(from("P"), totals.pending), PCT, "Belum disetujui, tidak termasuk Approved Actual", PENDING],
    ["Jumlah Work Item", model.items.length, "0", `Basis bobot : ${model.weightBasisLabel}`],
  ];
  rows.forEach(([label, value, numFmt, note, fill], i) => {
    put(ws, FIRST_ROW + i, 1, label, { bold: true, fill });
    put(ws, FIRST_ROW + i, 2, value, { numFmt, bold: true, fill });
    put(ws, FIRST_ROW + i, 3, note, TEXT);
  });
}

function writeEntriesSheet(wb: ExcelJS.Workbook, model: ProgressWorkbookModel, entries: ProgressEntryLogRow[]) {
  const ws = addSheet(wb, ENTRIES_SHEET, [5, 12, 12, 14, 7, 12, 12, 14, 24, 24, 50]);
  writeTitle(ws, model, "DAFTAR ENTRI PROGRESS", `Entri s.d. ${model.asOf}`);
  writeHeader(ws, [
    { label: "NO" },
    { label: "TANGGAL" },
    { label: "PERIODE" },
    { label: "ITEM CODE" },
    { label: "UOM" },
    { label: "APPROVED QTY", fill: APPROVED },
    { label: "PENDING QTY", fill: PENDING },
    { label: "STATUS" },
    { label: "DIAJUKAN OLEH" },
    { label: "DIPUTUSKAN OLEH" },
    { label: "CATATAN" },
  ]);
  entries.forEach((e, i) => {
    const r = FIRST_ROW + i;
    put(ws, r, 1, i + 1, CENTER);
    put(ws, r, 2, e.entryDate, CENTER);
    put(ws, r, 3, e.periodLabel, CENTER);
    put(ws, r, 4, e.itemCode, TEXT);
    put(ws, r, 5, e.uom, CENTER);
    put(ws, r, 6, e.isApproved ? e.qty : null, { numFmt: NUM });
    put(ws, r, 7, e.isPending ? e.qty : null, { numFmt: NUM });
    put(ws, r, 8, e.statusLabel, CENTER);
    put(ws, r, 9, e.submittedBy, TEXT);
    put(ws, r, 10, e.reviewedBy, TEXT);
    put(ws, r, 11, e.notes, TEXT);
  });
}

export function buildProgressWorkbook(model: ProgressWorkbookModel): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ESTIMA";
  wb.calcProperties.fullCalcOnLoad = true;
  // Ringkasan tampil paling depan, tetapi isinya bergantung pada total Weighted Progress.
  const summary = model.includeSummary && model.weighted ? addSheet(wb, SUMMARY_SHEET, [24, 14, 60]) : null;
  for (const sheet of model.quantitySheets) writeQuantitySheet(wb, model, sheet);
  if (model.weighted) {
    const totals = writeWeightedSheet(wb, model, model.weighted);
    if (summary) writeSummarySheet(summary, model, totals);
  }
  if (model.entries) writeEntriesSheet(wb, model, model.entries);
  return wb;
}
