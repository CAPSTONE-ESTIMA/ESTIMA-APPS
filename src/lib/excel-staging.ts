import * as XLSX from "xlsx";
import type {
  ExcelColumnMapping,
  ExcelStagedCanonicalRow,
  ExcelStagingResult,
  ExcelWorkItemBaseline,
  ParsedExcelImportProfileInput,
} from "@/features/excel/schema";

const ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"] as const;
type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

export function validateSpreadsheetExtension(fileName: string): AllowedExtension {
  const lower = fileName.trim().toLowerCase();
  const ext = ALLOWED_EXTENSIONS.find((e) => lower.endsWith(e));
  if (!ext) {
    throw new Error(
      "Format file tidak didukung. Hanya menerima .xlsx, .xls, atau .csv (tanpa macro)."
    );
  }
  return ext;
}

export async function computeFileSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  throw new Error("Web Crypto API (SHA-256) tidak tersedia di browser ini.");
}

function normalizeHeaderKey(header: unknown): string {
  return String(header ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

const pad2 = (value: string | number) => String(value).padStart(2, "0");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Tanggal akhir dari teks periode, misalnya "PERIOD FROM APR 06 TO APR 12 - 2026" -> 2026-04-12.
 * Tahun wajib tertulis; tanpa tahun hasilnya null supaya tidak menebak.
 */
export function parsePeriodEnd(text: string): string | null {
  const year = text.match(/\b(20\d{2})\b/)?.[1];
  const days = [...text.matchAll(/\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})\b(?!\d)/gi)].filter((m) =>
    MONTHS.includes(m[1].toLowerCase())
  );
  const last = days.at(-1);
  if (!year || !last || !/\bto\b/i.test(text)) return null;
  return `${year}-${pad2(MONTHS.indexOf(last[1].toLowerCase()) + 1)}-${pad2(last[2])}`;
}

function normalizeDateValue(raw: unknown, dateFormat: string): string {
  if (typeof raw === "number" && raw > 25000 && raw < 70000) {
    const date = new Date(Math.round((raw - 25569) * 86400 * 1000));
    return date.toISOString().slice(0, 10);
  }
  const str = String(raw ?? "").trim();
  if (!str) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // Support DD/MM/YYYY or DD-MM-YYYY common in client sheets
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, first, second, yyyy] = dmy;
    const [dd, mm] = dateFormat === "MM/DD/YYYY" ? [second, first] : [first, second];
    return `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
  }

  const periodEnd = parsePeriodEnd(str);
  if (periodEnd) return periodEnd;

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    // Komponen lokal: toISOString() akan mundur satu hari di zona WIB.
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return str;
}

function parseOptionalNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).trim().replace(/,/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildHeaderIndex(headerCells: unknown[]): Map<string, number> {
  const index = new Map<string, number>();
  headerCells.forEach((cell, colIdx) => {
    const key = normalizeHeaderKey(cell);
    if (key && !index.has(key)) {
      index.set(key, colIdx);
    }
  });
  return index;
}

/** Rujukan posisi: "[K]" kolom K, "[A6]" satu sel tetap, "[B]+[C]" gabungan beberapa rujukan. */
type CellRef = { column: number; row: number | null };

function parseCellRefs(mapped: string): CellRef[] | null {
  const parts = mapped.split("+").map((part) => part.trim().match(/^\[([A-Z]{1,3})([1-9]\d*)?\]$/i));
  if (parts.some((part) => !part)) return null;
  return parts.map((part) => ({
    column: XLSX.utils.decode_col(part![1].toUpperCase()),
    row: part![2] ? Number(part![2]) - 1 : null,
  }));
}

type CellReader = (rowIdx: number) => unknown;

/** Null berarti field dipetakan ke judul kolom yang tidak ada di baris header. */
function createReader(matrix: unknown[][], headerIndex: Map<string, number>, mapped: string): CellReader | null {
  if (!mapped.trim()) return () => "";
  const refs = parseCellRefs(mapped);
  if (!refs) {
    const column = headerIndex.get(normalizeHeaderKey(mapped));
    return column === undefined ? null : (rowIdx) => matrix[rowIdx]?.[column] ?? "";
  }
  const read = (ref: CellRef, rowIdx: number) => matrix[ref.row ?? rowIdx]?.[ref.column] ?? "";
  if (refs.length === 1) return (rowIdx) => read(refs[0], rowIdx);
  return (rowIdx) =>
    refs
      .map((ref) => String(read(ref, rowIdx)).trim())
      .filter(Boolean)
      .join(" ");
}

const cleanText = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

/** "WP-*" cocok dengan WP-41, WP-42, dan seterusnya. Tanpa "*" nama harus sama persis (abaikan kapital). */
export function findMatchingSheets(sheetNames: readonly string[], pattern: string): string[] {
  const source = pattern
    .trim()
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  const regex = new RegExp(`^${source}$`, "i");
  return sheetNames.filter((name) => regex.test(name.trim()));
}

function readMatrix(worksheet: XLSX.WorkSheet): unknown[][] {
  if (!worksheet["!ref"]) return [];
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  // Selalu mulai dari A1 dan simpan baris kosong, supaya nomor baris sama dengan yang terlihat di Excel.
  range.s = { r: 0, c: 0 };
  return XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: "", blankrows: true, raw: true, range });
}

function readWorkbook(buffer: ArrayBuffer): XLSX.WorkBook {
  // Never execute macros or formulas; only cached cell values are read.
  return XLSX.read(buffer, { type: "array", bookVBA: false, cellFormula: false, cellHTML: false, cellDates: false });
}

export interface InspectedColumn {
  /** Rujukan siap pakai untuk mapping, misalnya "[K]". */
  ref: string;
  label: string;
}

export interface InspectedWorkbook {
  fileName: string;
  sheets: { name: string; rows: string[][] }[];
}

const INSPECT_ROWS = 40;

/** Membaca baris awal setiap sheet untuk membantu pengguna menyusun mapping dari file contoh. */
export async function inspectSpreadsheetFile(file: File): Promise<InspectedWorkbook> {
  validateSpreadsheetExtension(file.name);
  const workbook = readWorkbook(await file.arrayBuffer());
  return {
    fileName: file.name,
    sheets: workbook.SheetNames.map((name) => ({
      name,
      rows: readMatrix(workbook.Sheets[name]).slice(0, INSPECT_ROWS).map((row) => row.map(cleanText)),
    })),
  };
}

/** Label kolom dari baris header, ditambah judul grup di atasnya: "THIS PERIOD › QTY". */
export function describeColumns(rows: readonly string[][], headerRow: number): InspectedColumn[] {
  const header = rows[headerRow - 1] ?? [];
  const above = rows[headerRow - 2] ?? [];
  const hasGroups = above.filter(Boolean).length > 1;
  const width = Math.max(header.length, above.length);
  const columns: InspectedColumn[] = [];
  let group = "";
  for (let c = 0; c < width; c += 1) {
    if (above[c]) group = above[c];
    const label = [hasGroups && (header[c] || above[c]) ? group : "", header[c] ?? ""].filter(Boolean).join(" › ");
    if (label) columns.push({ ref: `[${XLSX.utils.encode_col(c)}]`, label });
  }
  return columns;
}

function isRowEmpty(cells: unknown[]): boolean {
  return cells.every((c) => String(c ?? "").trim() === "");
}

const FIELD_LABELS: Record<keyof ExcelColumnMapping, string> = {
  workItemCode: "Work Item Code",
  equipmentOrTag: "Equipment / Tag",
  description: "Description",
  contractQty: "Contract Qty",
  qtyDone: "Qty Done",
  uom: "UOM",
  date: "Date",
  remarks: "Remarks",
};

function buildItemCode(raw: unknown, profile: ParsedExcelImportProfileInput): string {
  const code = cleanText(raw);
  if (!code) return "";
  const { codePrefix, codePadLength } = profile.layout;
  return codePrefix + (/^\d+$/.test(code) ? code.padStart(codePadLength, "0") : code);
}

/**
 * Parses `.xlsx`, `.xls`, or `.csv` safely in memory without macro execution,
 * computes SHA-256 checksum, and maps cells to canonical staging rows using the selected
 * Import Profile. `sheetName` picks one sheet when the profile pattern matches several;
 * by default the last (newest) one is read.
 */
export async function stageSpreadsheetFile(
  file: File,
  profile: ParsedExcelImportProfileInput,
  sheetName?: string
): Promise<ExcelStagingResult> {
  const extension = validateSpreadsheetExtension(file.name);
  const buffer = await file.arrayBuffer();
  const checksumSha256 = await computeFileSha256Hex(buffer);
  const workbook = readWorkbook(buffer);

  const availableSheets = workbook.SheetNames ?? [];
  if (availableSheets.length === 0) {
    throw new Error("File spreadsheet kosong atau tidak memiliki worksheet.");
  }

  // CSV tidak menyimpan nama sheet, jadi satu-satunya sheet selalu dipakai.
  const matchingSheets =
    extension === ".csv" ? [availableSheets[0]] : findMatchingSheets(availableSheets, profile.sheetName);
  if (matchingSheets.length === 0) {
    throw new Error(
      `Sheet "${profile.sheetName}" tidak ada di file ini. Sheet yang tersedia: ${availableSheets.join(", ")}. Pilih profil lain atau ubah Sheet Name di profil.`
    );
  }
  const sheetUsed = sheetName && matchingSheets.includes(sheetName) ? sheetName : matchingSheets.at(-1)!;

  const matrix = readMatrix(workbook.Sheets[sheetUsed]);
  const headerIdx = profile.headerRow - 1;
  const dataStartIdx = Math.max(headerIdx + 1, profile.dataStartRow - 1);
  const headerCells = matrix[headerIdx] ?? [];
  const headerIndex = buildHeaderIndex(headerCells);

  const missingFields: (keyof ExcelColumnMapping)[] = [];
  const readers = {} as Record<keyof ExcelColumnMapping, CellReader>;
  for (const field of Object.keys(FIELD_LABELS) as (keyof ExcelColumnMapping)[]) {
    const reader = createReader(matrix, headerIndex, profile.columnMapping[field]);
    if (!reader) missingFields.push(field);
    readers[field] = reader ?? (() => "");
  }
  const missingRequired = missingFields.filter((field) => field === "workItemCode" || field === "qtyDone");
  if (missingRequired.length > 0) {
    const list = missingRequired.map((f) => `${FIELD_LABELS[f]} ("${profile.columnMapping[f]}")`).join(" dan ");
    throw new Error(
      `Kolom ${list} tidak ditemukan di baris header ${profile.headerRow} sheet ${sheetUsed}. Periksa Header Row dan mapping di profil "${profile.name}".`
    );
  }

  const rows: ExcelStagedCanonicalRow[] = [];
  const skippedRows = { nonItem: 0, zeroQty: 0 };
  let section = "";

  for (let r = dataStartIdx; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    if (isRowEmpty(cells)) continue;

    const rawCode = cleanText(readers.workItemCode(r));
    const description = cleanText(readers.description(r));
    if (profile.layout.itemRows === "numeric_code" && !/^\d+$/.test(rawCode)) {
      if (description) section = description;
      skippedRows.nonItem += 1;
      continue;
    }

    const rawQty = readers.qtyDone(r);
    const qtyDone = parseOptionalNumber(rawQty);
    // Teks yang bukan angka tetap ditampilkan supaya kesalahan isi tidak hilang diam-diam.
    if (profile.layout.skipZeroQty && (qtyDone === 0 || cleanText(rawQty) === "")) {
      skippedRows.zeroQty += 1;
      continue;
    }

    const rawRow: Record<string, string> = {};
    headerCells.forEach((h, idx) => {
      const label = cleanText(h);
      if (!label) return;
      const key = label in rawRow ? `${label} [${XLSX.utils.encode_col(idx)}]` : label;
      rawRow[key] = cleanText(cells[idx]);
    });

    rows.push({
      rowNumber: r + 1,
      section,
      workItemCode: buildItemCode(rawCode, profile),
      equipmentOrTag: cleanText(readers.equipmentOrTag(r)),
      description,
      contractQty: parseOptionalNumber(readers.contractQty(r)),
      qtyDone,
      rawQtyDone: cleanText(rawQty),
      uom: cleanText(readers.uom(r)),
      date: normalizeDateValue(readers.date(r), profile.dateFormat),
      remarks: cleanText(readers.remarks(r)),
      rawRow,
    });
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    extension,
    checksumSha256,
    sheetUsed,
    availableSheets,
    matchingSheets,
    detectedHeaders: headerCells.map(cleanText).filter(Boolean),
    missingFields,
    skippedRows,
    rows,
  };
}

type SampleRow = Record<keyof ExcelColumnMapping, string | number>;

/** Kebalikan dari `buildItemCode`: INS-007 -> 7 untuk profil bernomor urut. */
export function toSheetCode(itemCode: string, profile: ParsedExcelImportProfileInput): string | number {
  const { itemRows, codePrefix } = profile.layout;
  const code = itemCode.startsWith(codePrefix) ? itemCode.slice(codePrefix.length) : itemCode;
  return itemRows === "numeric_code" && /^\d+$/.test(code) ? Number(code) : code;
}

/** Workbook contoh dengan tata letak yang sama dengan profil, sehingga bisa langsung di-stage ulang. */
export function buildSampleWorkbookForProfile(
  profile: ParsedExcelImportProfileInput,
  today: string,
  customRows?: readonly SampleRow[]
): XLSX.WorkBook {
  const { columnMapping, layout, headerRow, dataStartRow } = profile;
  const numericCode = layout.itemRows === "numeric_code";
  const samples: readonly SampleRow[] = customRows ?? [
    { workItemCode: numericCode ? 1 : "WI-SCF-001", equipmentOrTag: "V-101", description: "Erection tubular scaffold tower V-101", contractQty: 120, qtyDone: 45, uom: "m2", date: today, remarks: "Progress minggu 1" },
    { workItemCode: numericCode ? 2 : "WI-INS-001", equipmentOrTag: "LINE-4IN-02", description: "Rockwool 50mm + Aluminium Cladding", contractQty: 80, qtyDone: 30, uom: "m2", date: today, remarks: "Area Process Unit 100" },
  ];

  const ws = XLSX.utils.aoa_to_sheet([]);
  const put = (r: number, c: number, value: string | number) =>
    XLSX.utils.sheet_add_aoa(ws, [[value]], { origin: { r, c } });

  const fields = Object.keys(FIELD_LABELS) as (keyof ExcelColumnMapping)[];
  const refsByField = new Map(fields.map((field) => [field, parseCellRefs(columnMapping[field])]));
  const taken = new Set([...refsByField.values()].flatMap((refs) => refs ?? []).filter((ref) => ref.row === null).map((ref) => ref.column));
  let nextFree = 0;

  for (const field of fields) {
    const mapped = columnMapping[field].trim();
    if (!mapped) continue;
    // Pada gabungan "[B]+[C]" isi contoh cukup ditulis di rujukan terakhir.
    const ref = refsByField.get(field)?.at(-1);
    if (ref && ref.row !== null) {
      put(ref.row, ref.column, samples[0][field]);
      continue;
    }
    while (!ref && taken.has(nextFree)) nextFree += 1;
    const column = ref ? ref.column : nextFree;
    taken.add(column);
    put(headerRow - 1, column, ref ? FIELD_LABELS[field] : mapped);
    samples.forEach((sample, i) => put(dataStartRow - 1 + i, column, sample[field]));
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (profile.sheetName.replace(/\*/g, "1") || "Progress").slice(0, 31));
  return wb;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Generates a clean sample `.xlsx` workbook matching the selected Import Profile for testing. */
export function downloadSampleWorkbookForProfile(
  profile: ParsedExcelImportProfileInput,
  workItems: readonly ExcelWorkItemBaseline[] = []
) {
  const today = todayIso();
  const rows: SampleRow[] = workItems
    .filter((w) => w.status !== "on_hold")
    .slice(0, 3)
    .map((w, idx) => {
      const remaining = Math.max(1, w.contractQty - (w.existingApprovedQty + w.existingPendingQty));
      return {
        workItemCode: toSheetCode(w.itemCode, profile),
        equipmentOrTag: `TAG-${idx + 1}`,
        description: w.description,
        contractQty: w.contractQty,
        qtyDone: Number(Math.max(1, Math.min(remaining, Math.round(w.contractQty * 0.25))).toFixed(2)),
        uom: w.uom,
        date: today,
        remarks: `Progress valid baris ${idx + 1}`,
      };
    });
  const wb = buildSampleWorkbookForProfile(profile, today, rows.length > 0 ? rows : undefined);
  XLSX.writeFile(wb, `sample-valid-${wb.SheetNames[0]}.xlsx`);
}

/**
 * Generates a validation test `.xlsx` workbook containing Valid, Warning (Overrun & UOM mismatch),
 * and Invalid (Unknown Work Item, Qty <= 0, Duplicate, Empty mandatory field) rows for SCRUM-73 QA.
 */
export function downloadValidationTestWorkbookForProfile(
  profile: ParsedExcelImportProfileInput,
  workItems: readonly ExcelWorkItemBaseline[] = []
) {
  const today = todayIso();
  const [first, second] = workItems;
  const codeA = toSheetCode(first?.itemCode ?? "WI-SCF-001", profile);
  const uomA = first?.uom ?? "m2";
  const contractA = first?.contractQty ?? 100;
  const codeB = toSheetCode(second?.itemCode ?? "WI-INS-001", profile);
  const uomB = second?.uom ?? "m";
  const contractB = second?.contractQty ?? 80;
  // Profil bernomor urut hanya membaca baris berkode angka.
  const unknown = (code: string, numeric: number) => (profile.layout.itemRows === "numeric_code" ? numeric : code);

  const row = (
    workItemCode: string | number,
    equipmentOrTag: string,
    description: string,
    contractQty: number,
    qtyDone: string | number,
    uom: string,
    date: string,
    remarks: string
  ): SampleRow => ({ workItemCode, equipmentOrTag, description, contractQty, qtyDone, uom, date, remarks });

  const rows: SampleRow[] = [
    // 1. Overrun Warning row on codeA
    row(codeA, "EQ-01", first?.description ?? "Item Overrun Test", contractA, contractA + 25, uomA, today, "Contoh Warning: Overrun > Contract Qty"),
    // 2. UOM Mismatch Warning row on codeB (if distinct from codeA)
    ...(codeB !== codeA
      ? [row(codeB, "EQ-02", second?.description ?? "Item UOM Mismatch", contractB, Math.max(1, Math.round(contractB * 0.2)), uomB.toLowerCase() === "m3" ? "lot" : "m3", today, "Contoh Warning: Mismatch UOM")]
      : []),
    // 3. Invalid: Unknown Work Item
    row(unknown("WI-TIDAK-ADA-999", 99999), "EQ-99", "Item tidak terdaftar di WBS", 50, 10, "m2", today, "Contoh Invalid: Work Item tidak ditemukan"),
    // 4. Invalid: Qty <= 0
    row(unknown("WI-QTY-NOL", 99998), "EQ-03", "Qty nol atau negatif", 50, 0, "m2", today, "Contoh Invalid: Qty <= 0"),
    // 5. Invalid: Duplicate of codeA
    row(codeA, "EQ-01", "Baris duplikat Work Item pertama", contractA, 5, uomA, today, "Contoh Invalid: Duplikat baris"),
    // 6. Invalid: Empty required field (Qty Done kosong)
    row(unknown("WI-KOSONG", 99997), "EQ-04", "Field wajib kosong", 40, "", "m2", "", "Contoh Invalid: Field wajib kosong"),
  ];
  const wb = buildSampleWorkbookForProfile(profile, today, rows);
  XLSX.writeFile(wb, `sample-uji-validasi-${wb.SheetNames[0]}.xlsx`);
}
