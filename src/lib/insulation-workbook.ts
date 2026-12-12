/**
 * Quantity Progress Sheet Insulation workbook (SCRUM-86).
 *
 * Mimics the client file "M-1 Progress insulation.xlsx": sheets `spect`, `W-n` (weekly
 * quantity sheet), `M-n` (monthly recap), `WP-n` (weighted weekly progress) and `MP-n`
 * (weighted monthly progress). Every number that the client file calculates is written as
 * a real Excel formula together with its cached result, so the file shows values in
 * previews (WhatsApp / Gmail) and recalculates in Excel / LibreOffice.
 *
 * Only depends on exceljs; all domain numbers (surface factor, approved quantities,
 * contract M², price) are prepared by the caller.
 */
import ExcelJS from "exceljs";

export const COMPANY_NAME = "PT. ESTIMA REKA SAKTI";

export interface WorkbookItemRow {
  id: string;
  code: string;
  tag: string;
  description: string;
  itemCount: number | null;
  pipeSizeInch: string | null;
  pipeOdMm: number | null;
  thicknessMm: number;
  isPipe: boolean;
  /** Fitting / valve multiplier applied inside the ROUND(PI()…) formula (1 for pipe). */
  multiplier: number;
  /** Cached surface factor (M² per sheet unit). */
  factor: number;
  contractM2: number;
  totalPrice: number;
  /** Approved quantity per date (YYYY-MM-DD) in the sheet unit (M / EA / M²). */
  daily: Record<string, number>;
  /** Approved M² before the report period. */
  previousM2: number;
  remarks: string;
}

export interface WorkbookCategory {
  label: string;
  rows: WorkbookItemRow[];
}

export interface WorkbookGroup {
  label: string;
  categories: WorkbookCategory[];
}

export interface WorkbookWeek {
  index: number;
  start: Date;
  end: Date;
  days: string[];
}

export interface WorkbookMaterial {
  section: "A" | "B";
  material: string;
  dimension: string;
  application: string;
  remarks: string;
}

export interface InsulationWorkbookModel {
  project: { name: string; client: string; contract: string; location: string };
  period: {
    type: "week" | "month";
    index: number;
    monthIndex: number;
    start: Date;
    end: Date;
    weeks: WorkbookWeek[];
  };
  groups: WorkbookGroup[];
  materials: WorkbookMaterial[];
}

export const INDIRECT_COST_ITEMS = [
  "Mobilization and Demobilization",
  "Temporary Facilities",
  "Project Management & Supervision",
  "Insurance",
  "HSE Management",
  "Others",
] as const;

// ---------------------------------------------------------------- helpers

const NUM = "#,##0.00";
const NUM3 = "#,##0.000";
const PRICE = "#,##0";
const PCT = "0.00%";
const DATE_SHORT = "d-mmm";
const DATE_LONG = "d-mmm-yyyy";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9E1F2" } };
const GROUP_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F2F2" } };
const TOTAL_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
const THIN: ExcelJS.Border = { style: "thin", color: { argb: "FF808080" } };
const BORDER: Partial<ExcelJS.Borders> = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const FONT = "Arial";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function sheetDate(date: Date) {
  return `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, "0")}`;
}

function periodText(start: Date, end: Date, withYear = false) {
  const base = `PERIOD FROM ( ${sheetDate(start)} ) TO ( ${sheetDate(end)} )`;
  return withYear ? `${base} - ${end.getUTCFullYear()}` : base;
}

/** Excel ROUND: half away from zero on the 15-digit decimal value. */
function round(value: number, digits: number) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  return (Math.sign(value) * Math.round(scaled)) / factor;
}

const fx = (formula: string, result: ExcelJS.CellValue): ExcelJS.CellFormulaValue =>
  ({ formula, result }) as ExcelJS.CellFormulaValue;

const q = (name: string) => `'${name}'`;
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

function setCell(
  ws: ExcelJS.Worksheet,
  address: string,
  value: ExcelJS.CellValue,
  style: { numFmt?: string; bold?: boolean; fill?: ExcelJS.Fill; align?: Partial<ExcelJS.Alignment>; size?: number } = {}
) {
  const cell = ws.getCell(address);
  cell.value = value;
  if (style.numFmt) cell.numFmt = style.numFmt;
  cell.font = { name: FONT, size: style.size ?? 10, bold: style.bold ?? false };
  if (style.fill) cell.fill = style.fill;
  if (style.align) cell.alignment = style.align;
  return cell;
}

function styleRange(
  ws: ExcelJS.Worksheet,
  fromCol: number,
  toCol: number,
  row: number,
  style: { border?: boolean; fill?: ExcelJS.Fill; bold?: boolean }
) {
  for (let c = fromCol; c <= toCol; c++) {
    const cell = ws.getRow(row).getCell(c);
    if (style.border) cell.border = BORDER;
    if (style.fill) cell.fill = style.fill;
    if (style.bold !== undefined) cell.font = { name: FONT, size: 10, ...(cell.font ?? {}), bold: style.bold };
  }
}

function col(letter: string) {
  let n = 0;
  for (const ch of letter) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function letter(n: number) {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function setupSheet(
  ws: ExcelJS.Worksheet,
  widths: number[],
  titleRows: string,
  freezeRow: number,
  freezeCol = 0
) {
  ws.columns = widths.map((width) => ({ width }));
  ws.views = [{ state: "frozen", xSplit: freezeCol, ySplit: freezeRow, showGridLines: false, zoomScale: 80 }];
  ws.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    printTitlesRow: titleRows,
    margins: { left: 0.4, right: 0.3, top: 0.55, bottom: 0.4, header: 0.25, footer: 0.15 },
  };
}

function signatureBlock(ws: ExcelJS.Worksheet, startRow: number, clientName: string, approvedCol: string) {
  setCell(ws, `B${startRow}`, "Prepared By", { bold: true });
  setCell(ws, `B${startRow + 1}`, COMPANY_NAME, { bold: true });
  setCell(ws, `${approvedCol}${startRow}`, "Approved By", { bold: true });
  setCell(ws, `${approvedCol}${startRow + 1}`, clientName, { bold: true });
  const line = startRow + 6;
  setCell(ws, `B${line}`, "( _______________ )");
  setCell(ws, `D${line}`, "( _______________ )");
  setCell(ws, `F${line}`, "( _______________ )");
  setCell(ws, `${approvedCol}${line}`, "( _______________ )");
  setCell(ws, `B${line + 1}`, "QC");
  setCell(ws, `D${line + 1}`, "Supervisor");
  setCell(ws, `F${line + 1}`, "Superintendent");
  setCell(ws, `B${line + 2}`, "Date :");
  setCell(ws, `${approvedCol}${line + 2}`, "Date :");
  return line + 2;
}

// ---------------------------------------------------------------- layout

interface ItemSlot {
  row: number;
  no: number;
  item: WorkbookItemRow;
}

interface CategorySlot {
  row: number;
  label: string;
  items: ItemSlot[];
}

interface GroupSlot {
  row: number;
  roman: string;
  label: string;
  categories: CategorySlot[];
}

interface Layout {
  indirectHeader: number;
  indirectRows: number[];
  subtotalIndirect: number;
  directHeader: number;
  groups: GroupSlot[];
  items: ItemSlot[];
  subtotalDirect: number;
  grandTotal: number;
  check: number;
  signature: number;
}

/** One row layout shared by W / M / WP / MP so cross-sheet links use the same row number. */
function buildLayout(groups: WorkbookGroup[]): Layout {
  const indirectHeader = 12;
  const indirectRows = INDIRECT_COST_ITEMS.map((_, i) => indirectHeader + 1 + i);
  const subtotalIndirect = indirectRows[indirectRows.length - 1] + 1;
  const directHeader = subtotalIndirect + 2;
  let row = directHeader + 1;
  let no = INDIRECT_COST_ITEMS.length;
  const items: ItemSlot[] = [];
  const groupSlots: GroupSlot[] = groups.map((group, gi) => {
    const slot: GroupSlot = { row: row++, roman: `II.${gi + 1}`, label: group.label, categories: [] };
    for (const category of group.categories) {
      const cat: CategorySlot = { row: row++, label: category.label, items: [] };
      for (const item of category.rows) {
        const itemSlot = { row: row++, no: ++no, item };
        cat.items.push(itemSlot);
        items.push(itemSlot);
      }
      slot.categories.push(cat);
    }
    return slot;
  });
  const subtotalDirect = row + 1;
  const grandTotal = subtotalDirect + 2;
  const check = grandTotal + 2;
  return {
    indirectHeader,
    indirectRows,
    subtotalIndirect,
    directHeader,
    groups: groupSlots,
    items,
    subtotalDirect,
    grandTotal,
    check,
    signature: check + 3,
  };
}

/** Writes `parent = SUM(children)` style subtotals for the given columns. */
function writeHierarchyTotals(
  ws: ExcelJS.Worksheet,
  layout: Layout,
  columns: string[],
  valueOf: (column: string, item: WorkbookItemRow) => number,
  numFmt: (column: string) => string
) {
  const groupTotals: Record<string, number[]> = {};
  for (const group of layout.groups) {
    const catTotals: Record<string, number> = {};
    for (const cat of group.categories) {
      if (cat.items.length === 0) continue;
      const first = cat.items[0].row;
      const last = cat.items[cat.items.length - 1].row;
      for (const c of columns) {
        const total = sum(cat.items.map((s) => valueOf(c, s.item)));
        catTotals[`${c}${cat.row}`] = total;
        setCell(ws, `${c}${cat.row}`, fx(`SUM(${c}${first}:${c}${last})`, total), { numFmt: numFmt(c), bold: true });
      }
    }
    for (const c of columns) {
      const refs = group.categories.map((cat) => `${c}${cat.row}`);
      const total = sum(refs.map((r) => catTotals[r] ?? 0));
      (groupTotals[c] ??= []).push(total);
      setCell(ws, `${c}${group.row}`, fx(refs.length ? refs.join("+") : "0", total), { numFmt: numFmt(c), bold: true });
    }
  }
  for (const c of columns) {
    const refs = layout.groups.map((g) => `${c}${g.row}`);
    const total = sum(groupTotals[c] ?? []);
    setCell(ws, `${c}${layout.subtotalDirect}`, fx(refs.length ? refs.join("+") : "0", total), {
      numFmt: numFmt(c),
      bold: true,
    });
  }
}

function writeRowLabels(
  ws: ExcelJS.Worksheet,
  layout: Layout,
  lastCol: number,
  labels: { item: (slot: ItemSlot) => void; indirect?: (row: number, label: string, no: number) => void }
) {
  setCell(ws, `A${layout.indirectHeader}`, "I", { bold: true });
  setCell(ws, `B${layout.indirectHeader}`, "INDIRECT COST", { bold: true });
  styleRange(ws, 1, lastCol, layout.indirectHeader, { fill: GROUP_FILL });
  layout.indirectRows.forEach((row, i) => {
    setCell(ws, `A${row}`, i + 1, { align: { horizontal: "center" } });
    setCell(ws, `B${row}`, INDIRECT_COST_ITEMS[i]);
    labels.indirect?.(row, INDIRECT_COST_ITEMS[i], i + 1);
  });
  setCell(ws, `A${layout.directHeader}`, "II", { bold: true });
  setCell(ws, `B${layout.directHeader}`, "DIRECT COST", { bold: true });
  styleRange(ws, 1, lastCol, layout.directHeader, { fill: GROUP_FILL });
  for (const group of layout.groups) {
    setCell(ws, `A${group.row}`, group.roman, { bold: true });
    setCell(ws, `B${group.row}`, group.label, { bold: true });
    styleRange(ws, 1, lastCol, group.row, { fill: GROUP_FILL });
    for (const cat of group.categories) {
      setCell(ws, `B${cat.row}`, cat.label, { bold: true });
      for (const slot of cat.items) {
        setCell(ws, `A${slot.row}`, slot.no, { align: { horizontal: "center", vertical: "top" } });
        labels.item(slot);
      }
    }
  }
  const lastRow = layout.grandTotal;
  for (let r = layout.indirectHeader; r <= lastRow; r++) styleRange(ws, 1, lastCol, r, { border: true });
  styleRange(ws, 1, lastCol, layout.grandTotal, { fill: TOTAL_FILL, bold: true });
}

// ---------------------------------------------------------------- per-row numbers

function weekQty(item: WorkbookItemRow, week: WorkbookWeek) {
  return sum(week.days.map((d) => item.daily[d] ?? 0));
}

function weekM2(item: WorkbookItemRow, week: WorkbookWeek) {
  return weekQty(item, week) * item.factor;
}

// ---------------------------------------------------------------- sheets

function writeSpect(wb: ExcelJS.Workbook, model: InsulationWorkbookModel) {
  const ws = wb.addWorksheet("spect");
  setupSheet(ws, [7.5, 9, 60, 38, 80, 25], "7:7", 7);
  setCell(ws, "A1", "Project");
  setCell(ws, "C1", `: ${model.project.name}`);
  setCell(ws, "A2", "Client");
  setCell(ws, "C2", `: ${model.project.client}`);
  setCell(ws, "A3", "Location");
  setCell(ws, "C3", `: ${model.project.location || "-"}`);
  setCell(ws, "F1", COMPANY_NAME, { bold: true, align: { horizontal: "right" } });
  setCell(ws, "A5", "MATERIAL SPECIFICATION", { bold: true, size: 12 });
  const headers: [string, string][] = [
    ["A7", "No."],
    ["B7", "Material"],
    ["D7", "Dimension"],
    ["E7", "Application"],
    ["F7", "Remarks"],
  ];
  for (const [addr, text] of headers) setCell(ws, addr, text, { bold: true, fill: HEADER_FILL, align: { horizontal: "center" } });
  ws.mergeCells("B7:C7");
  styleRange(ws, 1, 6, 7, { border: true, fill: HEADER_FILL });

  let row = 9;
  let no = 0;
  const sections: [WorkbookMaterial["section"], string][] = [
    ["A", "Insulation materials"],
    ["B", "Ancillary, fixing and accessories materials"],
  ];
  for (const [section, title] of sections) {
    setCell(ws, `A${row}`, section, { bold: true, align: { horizontal: "center" } });
    setCell(ws, `B${row}`, title, { bold: true });
    styleRange(ws, 1, 6, row, { border: true, fill: GROUP_FILL });
    row++;
    const items = model.materials.filter((m) => m.section === section);
    if (items.length === 0) {
      setCell(ws, `B${row}`, "-");
      ws.mergeCells(`B${row}:C${row}`);
      styleRange(ws, 1, 6, row, { border: true });
      row++;
    }
    for (const material of items) {
      no++;
      setCell(ws, `A${row}`, no, { align: { horizontal: "center", vertical: "top" } });
      setCell(ws, `B${row}`, material.material, { align: { wrapText: true, vertical: "top" } });
      ws.mergeCells(`B${row}:C${row}`);
      setCell(ws, `D${row}`, material.dimension, { align: { wrapText: true, vertical: "top" } });
      setCell(ws, `E${row}`, material.application, { align: { wrapText: true, vertical: "top" } });
      setCell(ws, `F${row}`, material.remarks, { align: { wrapText: true, vertical: "top" } });
      styleRange(ws, 1, 6, row, { border: true });
      row++;
    }
    row++;
  }
}

function weeklySheetName(index: number) {
  return `W-${index}`;
}

function writeWeekly(
  wb: ExcelJS.Workbook,
  model: InsulationWorkbookModel,
  layout: Layout,
  week: WorkbookWeek,
  previousWeekSheet: string | null
) {
  const name = weeklySheetName(week.index);
  const ws = wb.addWorksheet(name);
  setupSheet(ws, [9, 10.7, 25.7, 36.4, 10.7, 10.7, 11, 11, 11, 13.7, 13.7, 13.7, 13.7, 13.7, 13.7, 13.7, 17.4, 12, 16, 8.7, 19.4], "7:11", 11, 4);

  setCell(ws, "A1", "Quantity Progress Sheet Insulation Work", { bold: true, size: 14 });
  setCell(ws, "U1", COMPANY_NAME, { bold: true, align: { horizontal: "right" } });
  setCell(ws, "A2", periodText(week.start, week.end), { bold: true });
  setCell(ws, "A3", "Project");
  setCell(ws, "C3", `: ${model.project.name}`);
  setCell(ws, "A4", "Client");
  setCell(ws, "C4", `: ${model.project.client}`);
  setCell(ws, "A5", "Contract");
  setCell(ws, "C5", `: ${model.project.contract || "-"}`);
  setCell(ws, "U5", fx("P9", week.end), { numFmt: DATE_LONG });

  // Table header (rows 7–11)
  setCell(ws, "J7", `WEEKLY - ${week.index}`, { bold: true, align: { horizontal: "center" } });
  ws.mergeCells("J7:P7");
  const h8: [string, string][] = [
    ["G8", "Pipe"],
    ["I8", "Insul."],
    ["R8", "Surface Area"],
  ];
  for (const [a, t] of h8) setCell(ws, a, t, { bold: true, align: { horizontal: "center" } });
  ws.mergeCells("G8:H8");
  ws.mergeCells("R8:S8");
  ["J", "K", "L", "M", "N", "O", "P"].forEach((c, i) => setCell(ws, `${c}8`, `D-${i + 1}`, { bold: true, align: { horizontal: "center" } }));
  const h9: [string, string][] = [
    ["A9", "NO."],
    ["B9", "DESCRIPTION"],
    ["E9", "Unit"],
    ["F9", "ITEM"],
    ["G9", "Size"],
    ["I9", "Thk."],
    ["Q9", "Total"],
    ["R9", "After Thickness"],
    ["U9", "REMARKS"],
  ];
  for (const [a, t] of h9) setCell(ws, a, t, { bold: true, align: { horizontal: "center", vertical: "middle" } });
  ws.mergeCells("B9:D9");
  ws.mergeCells("G9:H9");
  ws.mergeCells("R9:S9");
  // D-1 date: first sheet is static, later sheets continue from the previous W sheet (+1 day).
  setCell(
    ws,
    "J9",
    previousWeekSheet ? fx(`${q(previousWeekSheet)}!P9+1`, week.start) : week.start,
    { numFmt: DATE_SHORT, bold: true, align: { horizontal: "center" } }
  );
  ["K", "L", "M", "N", "O", "P"].forEach((c, i) => {
    const prev = String.fromCharCode(c.charCodeAt(0) - 1);
    const date = new Date(week.start.getTime() + (i + 1) * 86_400_000);
    setCell(ws, `${c}9`, fx(`${prev}9+1`, date), { numFmt: DATE_SHORT, bold: true, align: { horizontal: "center" } });
  });
  const h10: [string, string][] = [
    ["G10", "(inch)"],
    ["H10", "(mm)"],
    ["I10", "(MM)"],
    ["J10", "(M)"],
    ["K10", "(M)"],
    ["L10", "(M)"],
    ["M10", "(M)"],
    ["N10", "(M)"],
    ["O10", "(M)"],
    ["P10", "(M)"],
    ["Q10", "(M)"],
    ["R10", "Unit"],
    ["S10", "Total (M²)"],
  ];
  for (const [a, t] of h10) setCell(ws, a, t, { bold: true, align: { horizontal: "center" } });
  const numbering = ["A", "B", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "U"];
  numbering.forEach((c, i) => setCell(ws, `${c}11`, i + 1, { align: { horizontal: "center" } }));
  for (let r = 7; r <= 11; r++) styleRange(ws, 1, 21, r, { border: true, fill: HEADER_FILL, bold: true });

  writeRowLabels(ws, layout, 21, {
    item: ({ row, item }) => {
      setCell(ws, `B${row}`, item.code, { align: { vertical: "top" } });
      setCell(ws, `C${row}`, item.isPipe ? item.description : item.tag, { align: { vertical: "top", wrapText: true } });
      setCell(ws, `D${row}`, item.isPipe ? item.tag : item.description, { align: { vertical: "top", wrapText: true } });
      if (item.itemCount !== null) {
        setCell(ws, `E${row}`, "ea", { align: { horizontal: "center" } });
        setCell(ws, `F${row}`, item.itemCount, { align: { horizontal: "center" } });
      }
      if (item.isPipe) {
        setCell(ws, `G${row}`, item.pipeSizeInch ?? "", { align: { horizontal: "center" } });
        setCell(ws, `H${row}`, item.pipeOdMm ?? null, { align: { horizontal: "center" } });
      }
      setCell(ws, `I${row}`, item.thicknessMm, { align: { horizontal: "center" } });
      ["J", "K", "L", "M", "N", "O", "P"].forEach((c, i) => {
        const qty = item.daily[week.days[i]] ?? 0;
        if (qty !== 0) setCell(ws, `${c}${row}`, round(qty, 4), { numFmt: NUM });
      });
      const total = weekQty(item, week);
      setCell(ws, `Q${row}`, fx(`SUM(J${row}:P${row})`, total), { numFmt: NUM });
      if (item.isPipe) {
        const mult = item.multiplier === 1 ? "" : `*${item.multiplier}`;
        setCell(ws, `R${row}`, fx(`ROUND(PI()*((H${row}+(2*I${row}))/1000${mult}),2)`, item.factor), { numFmt: NUM3 });
      } else {
        setCell(ws, `R${row}`, item.factor, { numFmt: NUM });
      }
      setCell(ws, `S${row}`, fx(`$Q${row}*R${row}`, total * item.factor), { numFmt: NUM });
      setCell(ws, `T${row}`, "M2", { align: { horizontal: "center" } });
      if (item.remarks) setCell(ws, `U${row}`, item.remarks, { align: { wrapText: true, vertical: "top" } });
    },
  });

  writeHierarchyTotals(
    ws,
    layout,
    ["Q", "S"],
    (c, item) => (c === "Q" ? weekQty(item, week) : weekM2(item, week)),
    (c) => (c === "S" ? NUM3 : NUM)
  );
  const first = layout.indirectRows[0];
  const last = layout.indirectRows[layout.indirectRows.length - 1];
  setCell(ws, `C${layout.subtotalIndirect}`, "SUB TOTAL INDIRECT", { bold: true });
  setCell(ws, `S${layout.subtotalIndirect}`, fx(`SUM(S${first}:S${last})`, 0), { numFmt: NUM3, bold: true });
  setCell(ws, `C${layout.subtotalDirect}`, "SUB TOTAL DIRECT", { bold: true });
  const direct = sum(layout.items.map((s) => weekM2(s.item, week)));
  setCell(ws, `C${layout.grandTotal}`, "GRAND TOTAL", { bold: true });
  setCell(ws, `S${layout.grandTotal}`, fx(`S${layout.subtotalIndirect}+S${layout.subtotalDirect}`, direct), {
    numFmt: NUM3,
    bold: true,
  });
  signatureBlock(ws, layout.signature, model.project.client, "R");
  return name;
}

function writeMonthly(wb: ExcelJS.Workbook, model: InsulationWorkbookModel, layout: Layout, weekSheets: string[]) {
  const name = `M-${model.period.monthIndex}`;
  const ws = wb.addWorksheet(name);
  const weeks = model.period.weeks;
  setupSheet(ws, [9, 10.7, 24.6, 36.4, 11, 11, 11, 17.7, 8.7, 15.7, 15.7, 15.7, 15.7, 15.7, 15.7, 15.7, 14.7, 19.4], "7:11", 11, 4);
  const first = weekSheets[0];

  setCell(ws, "A1", "Quantity Progress Sheet Insulation Work", { bold: true, size: 14 });
  setCell(ws, "R1", COMPANY_NAME, { bold: true, align: { horizontal: "right" } });
  setCell(ws, "A2", periodText(model.period.start, model.period.end), { bold: true });
  setCell(ws, "A3", "Project");
  setCell(ws, "C3", fx(`${q(first)}!C3`, `: ${model.project.name}`));
  setCell(ws, "A4", "Client");
  setCell(ws, "C4", fx(`${q(first)}!C4`, `: ${model.project.client}`));
  setCell(ws, "A5", "Contract");
  setCell(ws, "C5", fx(`${q(first)}!C5`, `: ${model.project.contract || "-"}`));

  const h8: [string, string][] = [
    ["G8", "Insul."],
    ["H8", "QTY - SCA"],
    ["J8", "LAST"],
    ["K8", "THIS"],
    ["L8", "COMMULATIF"],
    ["M8", `MONTHLY - ${model.period.monthIndex}`],
  ];
  for (const [a, t] of h8) setCell(ws, a, t, { bold: true, align: { horizontal: "center", vertical: "middle" } });
  ws.mergeCells("L8:L9");
  ws.mergeCells("M8:P8");
  const h9: [string, string][] = [
    ["A9", "NO."],
    ["B9", "DESCRIPTION"],
    ["G9", "Thk."],
    ["H9", "(unit)"],
    ["J9", "month"],
    ["K9", "month"],
    ["Q9", "Total"],
    ["R9", "REMARKS"],
  ];
  for (const [a, t] of h9) setCell(ws, a, t, { bold: true, align: { horizontal: "center" } });
  ws.mergeCells("B9:D9");
  ["M", "N", "O", "P"].forEach((c, i) => setCell(ws, `${c}9`, weekSheets[i] ?? "", { bold: true, align: { horizontal: "center" } }));
  const h10: [string, string][] = [
    ["G10", "(MM)"],
    ["H10", "(M2)"],
    ["J10", "(M2)"],
    ["K10", "(M2)"],
    ["L10", "(M2)"],
    ["M10", "(M2)"],
    ["N10", "(M2)"],
    ["O10", "(M2)"],
    ["P10", "(M2)"],
    ["Q10", "M²"],
  ];
  for (const [a, t] of h10) setCell(ws, a, t, { bold: true, align: { horizontal: "center" } });
  ["A", "B", "G", "H", "J", "K", "L", "M", "N", "O", "P", "Q", "R"].forEach((c, i) =>
    setCell(ws, `${c}11`, i + 1, { align: { horizontal: "center" } })
  );
  for (let r = 7; r <= 11; r++) styleRange(ws, 1, 18, r, { border: true, fill: HEADER_FILL, bold: true });

  const weekCols = ["M", "N", "O", "P"];
  const thisMonth = (item: WorkbookItemRow) => sum(weeks.map((w) => weekM2(item, w)));

  writeRowLabels(ws, layout, 18, {
    item: ({ row, item }) => {
      setCell(ws, `B${row}`, item.code);
      setCell(ws, `C${row}`, item.isPipe ? item.description : item.tag, { align: { wrapText: true, vertical: "top" } });
      setCell(ws, `D${row}`, item.isPipe ? item.tag : item.description, { align: { wrapText: true, vertical: "top" } });
      if (item.itemCount !== null) {
        setCell(ws, `E${row}`, "ea", { align: { horizontal: "center" } });
        setCell(ws, `F${row}`, item.itemCount, { align: { horizontal: "center" } });
      }
      setCell(ws, `G${row}`, item.thicknessMm, { align: { horizontal: "center" } });
      setCell(ws, `H${row}`, item.contractM2, { numFmt: NUM });
      setCell(ws, `I${row}`, "m2", { align: { horizontal: "center" } });
      setCell(ws, `J${row}`, round(item.previousM2, 4), { numFmt: NUM });
      const k = thisMonth(item);
      setCell(ws, `K${row}`, fx(`Q${row}`, k), { numFmt: NUM });
      setCell(ws, `L${row}`, fx(`J${row}+K${row}`, item.previousM2 + k), { numFmt: NUM });
      weekCols.forEach((c, i) => {
        if (!weekSheets[i]) return;
        setCell(ws, `${c}${row}`, fx(`${q(weekSheets[i])}!S${row}`, weekM2(item, weeks[i])), { numFmt: NUM });
      });
      setCell(ws, `Q${row}`, fx(`SUM(M${row}:P${row})`, k), { numFmt: NUM });
      if (item.remarks) setCell(ws, `R${row}`, item.remarks, { align: { wrapText: true } });
    },
  });

  const valueOf = (c: string, item: WorkbookItemRow) => {
    switch (c) {
      case "H":
        return item.contractM2;
      case "J":
        return item.previousM2;
      case "K":
      case "Q":
        return thisMonth(item);
      case "L":
        return item.previousM2 + thisMonth(item);
      default: {
        const i = weekCols.indexOf(c);
        return i >= 0 && weeks[i] ? weekM2(item, weeks[i]) : 0;
      }
    }
  };
  const totalCols = ["H", "J", "K", "L", "M", "N", "O", "P", "Q"];
  writeHierarchyTotals(ws, layout, totalCols, valueOf, () => NUM3);
  setCell(ws, `C${layout.subtotalIndirect}`, "SUB TOTAL INDIRECT", { bold: true });
  setCell(ws, `C${layout.subtotalDirect}`, "SUB TOTAL DIRECT", { bold: true });
  setCell(ws, `C${layout.grandTotal}`, "GRAND TOTAL", { bold: true });
  for (const c of totalCols) {
    const total = sum(layout.items.map((s) => valueOf(c, s.item)));
    setCell(ws, `${c}${layout.grandTotal}`, fx(`${c}${layout.subtotalDirect}`, total), { numFmt: NUM3, bold: true });
  }
  // Control check: every weekly column must equal that W sheet's grand total.
  weekCols.forEach((c, i) => {
    if (!weekSheets[i]) return;
    setCell(
      ws,
      `${c}${layout.check}`,
      fx(`IF(ROUND(${c}${layout.subtotalDirect},2)=ROUND(${q(weekSheets[i])}!S${layout.grandTotal},2),"OK","CHECK !!")`, "OK"),
      { bold: true, align: { horizontal: "center" } }
    );
  });
  signatureBlock(ws, layout.signature, model.project.client, "M");
  return name;
}

interface ProgressSheetSource {
  /** Previous cumulative QTY (column H) per row: static value or a formula into the previous sheet. */
  previous: (row: number, item: WorkbookItemRow) => ExcelJS.CellValue;
  previousValue: (item: WorkbookItemRow) => number;
  /** This-period QTY (column K) formula per row. */
  thisPeriod: (row: number, item: WorkbookItemRow) => string;
  thisValue: (item: WorkbookItemRow) => number;
  /** Formula for the control-check reference (M² of the period). */
  checkRef: string;
}

function writeProgress(
  wb: ExcelJS.Workbook,
  model: InsulationWorkbookModel,
  layout: Layout,
  name: string,
  title: string,
  period: { start: Date; end: Date },
  dateRef: ExcelJS.CellValue,
  source: ProgressSheetSource
) {
  const ws = wb.addWorksheet(name);
  setupSheet(ws, [9.9, 8.7, 54.7, 9, 18, 22.4, 14, 18, 13, 14, 18, 13, 14, 18, 14, 14, 23.9, 9.6, 39.9], "8:10", 10, 3);

  setCell(ws, "A1", COMPANY_NAME, { bold: true, size: 14 });
  setCell(ws, "A2", "Project");
  setCell(ws, "C2", `:  ${model.project.name}`);
  setCell(ws, "A3", "Client");
  setCell(ws, "C3", `:  ${model.project.client}`);
  setCell(ws, "A4", "No Contract");
  setCell(ws, "C4", `:  ${model.project.contract || "-"}`);
  setCell(ws, "A5", title, { bold: true, size: 12 });
  setCell(ws, "A6", periodText(period.start, period.end, true), { bold: true });
  setCell(ws, "Q7", dateRef, { numFmt: "mmmm d, yyyy" });

  const center = { horizontal: "center" as const, vertical: "middle" as const, wrapText: true };
  const h8: [string, string][] = [
    ["A8", "No"],
    ["B8", "Description"],
    ["D8", "Unit"],
    ["E8", "QTY CONTRACT (PO)"],
    ["H8", "PREVIOUS COMMULATIVE"],
    ["K8", "THIS PERIOD"],
    ["N8", "COMMULATIVE TO DATE"],
    ["Q8", "Remarks"],
  ];
  for (const [a, t] of h8) setCell(ws, a, t, { bold: true, align: center });
  ws.mergeCells("A8:A9");
  ws.mergeCells("B8:C9");
  ws.mergeCells("D8:D9");
  ws.mergeCells("E8:G8");
  ws.mergeCells("H8:J8");
  ws.mergeCells("K8:M8");
  ws.mergeCells("N8:P8");
  ws.mergeCells("Q8:Q9");
  const h9: [string, string][] = [
    ["E9", "TOTAL QTY"],
    ["F9", "Total\nHarga"],
    ["G9", "WF\n%"],
    ["H9", "QTY"],
    ["I9", "Progress\n%"],
    ["J9", "WF\n%"],
    ["K9", "QTY"],
    ["L9", "Progress\n%"],
    ["M9", "WF\n%"],
    ["N9", "QTY"],
    ["O9", "Progress\n%"],
    ["P9", "WF\n%"],
  ];
  for (const [a, t] of h9) setCell(ws, a, t, { bold: true, align: center });
  const h10: [string, string][] = [
    ["E10", "( a )"],
    ["G10", "( b )"],
    ["H10", "( c=data )"],
    ["I10", "( d=c/a)"],
    ["J10", "( e=b*d )"],
    ["K10", "( f=data )"],
    ["L10", "( g=f/a )"],
    ["M10", "( h=b*g )"],
    ["N10", "( i=c+f )"],
    ["O10", "( j=d+g )"],
    ["P10", "( k=e+h )"],
  ];
  for (const [a, t] of h10) setCell(ws, a, t, { align: { horizontal: "center" } });
  for (let r = 8; r <= 10; r++) styleRange(ws, 1, 17, r, { border: true, fill: HEADER_FILL, bold: true });

  const totalPrice = sum(layout.items.map((s) => s.item.totalPrice));
  const priceRef = `$F$${layout.grandTotal}`;
  const wf = (item: WorkbookItemRow) => (totalPrice > 0 ? round(item.totalPrice / totalPrice, 6) : 0);
  const pct = (qty: number, total: number) => (total > 0 ? round(qty / total, 6) : 0);
  const rowValues = (item: WorkbookItemRow) => {
    const g = wf(item);
    const h = source.previousValue(item);
    const k = source.thisValue(item);
    const i = pct(h, item.contractM2);
    const l = pct(k, item.contractM2);
    const j = round(i * g, 6);
    const m = round(l * g, 6);
    return { E: item.contractM2, F: item.totalPrice, G: g, H: h, I: i, J: j, K: k, L: l, M: m, N: h + k, O: i + l, P: j + m };
  };

  const writeFormulaRow = (row: number, v: Record<string, number>) => {
    setCell(ws, `G${row}`, fx(`IFERROR(ROUND(F${row}/${priceRef},6),0)`, v.G), { numFmt: PCT });
    setCell(ws, `I${row}`, fx(`IFERROR(ROUND(H${row}/$E${row},6),0)`, v.I), { numFmt: PCT });
    setCell(ws, `J${row}`, fx(`ROUND(I${row}*$G${row},6)`, v.J), { numFmt: PCT });
    setCell(ws, `L${row}`, fx(`IFERROR(ROUND(K${row}/$E${row},6),0)`, v.L), { numFmt: PCT });
    setCell(ws, `M${row}`, fx(`ROUND(L${row}*$G${row},6)`, v.M), { numFmt: PCT });
    setCell(ws, `N${row}`, fx(`H${row}+K${row}`, v.N), { numFmt: NUM });
    setCell(ws, `O${row}`, fx(`I${row}+L${row}`, v.O), { numFmt: PCT });
    setCell(ws, `P${row}`, fx(`J${row}+M${row}`, v.P), { numFmt: PCT });
  };

  writeRowLabels(ws, layout, 17, {
    indirect: (row) => {
      setCell(ws, `D${row}`, "Lot", { align: { horizontal: "center" } });
      setCell(ws, `E${row}`, 1, { numFmt: NUM });
      setCell(ws, `F${row}`, 0, { numFmt: PRICE });
      writeFormulaRow(row, { G: 0, I: 0, J: 0, L: 0, M: 0, N: 0, O: 0, P: 0 });
    },
    item: ({ row, item }) => {
      const v = rowValues(item);
      setCell(ws, `B${row}`, item.code, { align: { vertical: "top" } });
      setCell(ws, `C${row}`, item.isPipe ? `${item.description} ${item.pipeSizeInch ?? ""} — ${item.tag}` : `${item.tag} — ${item.description}`, {
        align: { wrapText: true, vertical: "top" },
      });
      setCell(ws, `D${row}`, "m2", { align: { horizontal: "center" } });
      setCell(ws, `E${row}`, item.contractM2, { numFmt: NUM });
      setCell(ws, `F${row}`, item.totalPrice, { numFmt: PRICE });
      const prev = source.previous(row, item);
      setCell(ws, `H${row}`, typeof prev === "number" ? round(prev, 4) : prev, { numFmt: NUM });
      setCell(ws, `K${row}`, fx(source.thisPeriod(row, item), v.K), { numFmt: NUM });
      writeFormulaRow(row, v);
      if (item.remarks) setCell(ws, `Q${row}`, item.remarks, { align: { wrapText: true } });
    },
  });

  // Group / category / direct subtotals.
  const sumCols = ["E", "F", "G", "H", "J", "K", "M", "N", "P"];
  const fmt = (c: string) => (c === "F" ? PRICE : ["G", "J", "M", "P"].includes(c) ? PCT : NUM);
  writeHierarchyTotals(ws, layout, sumCols, (c, item) => rowValues(item)[c as keyof ReturnType<typeof rowValues>], fmt);
  for (const g of layout.groups) setCell(ws, `D${g.row}`, "M2", { align: { horizontal: "center" } });
  for (const g of layout.groups) for (const cat of g.categories) setCell(ws, `D${cat.row}`, "M2", { align: { horizontal: "center" } });

  // Indirect header = SUM of indirect items; direct header = subtotal direct.
  const ind0 = layout.indirectRows[0];
  const ind1 = layout.indirectRows[layout.indirectRows.length - 1];
  const directTotals: Record<string, number> = {};
  for (const c of sumCols) {
    setCell(ws, `${c}${layout.indirectHeader}`, fx(`SUM(${c}${ind0}:${c}${ind1})`, c === "E" ? INDIRECT_COST_ITEMS.length : 0), {
      numFmt: fmt(c),
      bold: true,
    });
    directTotals[c] = sum(layout.items.map((s) => rowValues(s.item)[c as keyof ReturnType<typeof rowValues>]));
    const cell = ws.getCell(`${c}${layout.subtotalDirect}`);
    const formula = (cell.value as ExcelJS.CellFormulaValue).formula;
    setCell(ws, `${c}${layout.directHeader}`, fx(formula, directTotals[c]), { numFmt: fmt(c), bold: true });
    ws.getCell(`${c}${layout.subtotalDirect}`).value = null;
  }
  setCell(ws, `B${layout.grandTotal}`, "T O T A L", { bold: true });
  for (const c of ["F", "G", "H", "J", "K", "M", "N", "P"]) {
    setCell(ws, `${c}${layout.grandTotal}`, fx(`${c}${layout.indirectHeader}+${c}${layout.directHeader}`, directTotals[c]), {
      numFmt: fmt(c),
      bold: true,
    });
  }
  setCell(ws, `S${layout.directHeader}`, fx(`IF(ROUND(K${layout.directHeader},2)=ROUND(${source.checkRef},2),"OK","CHECK !!")`, "OK"), {
    bold: true,
    align: { horizontal: "center" },
  });
  signatureBlock(ws, layout.signature, model.project.client, "N");
  return name;
}

/** Build the whole workbook for a weekly (W-n, WP-n) or monthly (W×4, M-n, WP×4, MP-n) report. */
export function buildInsulationWorkbook(model: InsulationWorkbookModel): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ESTIMA";
  wb.company = COMPANY_NAME;
  wb.title = `Quantity Progress Sheet Insulation — ${model.project.name}`;
  wb.calcProperties = { fullCalcOnLoad: true };

  const layout = buildLayout(model.groups);
  const weeks = model.period.weeks;
  const monthly = model.period.type === "month";

  writeSpect(wb, model);
  const weekSheets: string[] = [];
  weeks.forEach((week, i) => {
    weekSheets.push(writeWeekly(wb, model, layout, week, i > 0 ? weekSheets[i - 1] : null));
  });
  const monthSheet = monthly ? writeMonthly(wb, model, layout, weekSheets) : null;

  const wpSheets: string[] = [];
  weeks.forEach((week, i) => {
    const name = `WP-${week.index}`;
    const weekCol = ["M", "N", "O", "P"][i];
    const prevSheet = i > 0 ? wpSheets[i - 1] : null;
    const prevValue = (item: WorkbookItemRow) => item.previousM2 + sum(weeks.slice(0, i).map((w) => weekM2(item, w)));
    writeProgress(wb, model, layout, name, "WEEKLY QUANTITY PROGRESS", week, fx(`${q(weekSheets[i])}!U5`, week.end), {
      previous: (row, item) => (prevSheet ? fx(`${q(prevSheet)}!N${row}`, prevValue(item)) : item.previousM2),
      previousValue: prevValue,
      thisPeriod: (row) => (monthSheet ? `${q(monthSheet)}!${weekCol}${row}` : `${q(weekSheets[i])}!S${row}`),
      thisValue: (item) => weekM2(item, week),
      checkRef: monthSheet ? `${q(monthSheet)}!${weekCol}${layout.subtotalDirect}` : `${q(weekSheets[i])}!S${layout.subtotalDirect}`,
    });
    wpSheets.push(name);
  });

  if (monthly && monthSheet) {
    const firstWp = wpSheets[0];
    writeProgress(
      wb,
      model,
      layout,
      `MP-${model.period.monthIndex}`,
      "MONTHLY QUANTITY PROGRESS",
      model.period,
      fx(`${q(weekSheets[weekSheets.length - 1])}!U5`, model.period.end),
      {
        previous: (row, item) => fx(`${q(firstWp)}!H${row}`, item.previousM2),
        previousValue: (item) => item.previousM2,
        thisPeriod: (row) => wpSheets.map((s) => `${q(s)}!K${row}`).join("+"),
        thisValue: (item) => sum(weeks.map((w) => weekM2(item, w))),
        checkRef: `${q(monthSheet)}!Q${layout.subtotalDirect}`,
      }
    );
  }
  return wb;
}

export function insulationWorkbookFilename(projectCode: string, period: { type: "week" | "month"; index: number }) {
  const safe = projectCode.replace(/[^A-Za-z0-9_-]+/g, "-");
  const tag = period.type === "week" ? `W-${period.index}` : `M-${period.index}`;
  return `${tag} Progress insulation ${safe}.xlsx`;
}

// Exported for tests.
export const __test = { buildLayout, col, letter };
