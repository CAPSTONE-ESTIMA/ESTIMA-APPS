import * as XLSX from "xlsx";
import type {
  ExcelColumnMapping,
  ExcelStagedCanonicalRow,
  ExcelStagingResult,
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

function normalizeDateValue(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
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
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  const parsed = Date.parse(str);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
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

function readMappedCell(
  rowCells: unknown[],
  headerIndex: Map<string, number>,
  mappedColumnName: string
): unknown {
  const idx = headerIndex.get(normalizeHeaderKey(mappedColumnName));
  if (idx === undefined) return "";
  return rowCells[idx] ?? "";
}

function isRowEmpty(cells: unknown[]): boolean {
  return cells.every((c) => String(c ?? "").trim() === "");
}

/**
 * Parses `.xlsx`, `.xls`, or `.csv` safely in memory without macro execution
 * (`bookVBA: false`, `cellFormula: false`), computes SHA-256 checksum,
 * and maps columns to canonical staging rows using the selected Import Profile.
 */
export async function stageSpreadsheetFile(
  file: File,
  profile: ParsedExcelImportProfileInput
): Promise<ExcelStagingResult> {
  const extension = validateSpreadsheetExtension(file.name);
  const buffer = await file.arrayBuffer();
  const checksumSha256 = await computeFileSha256Hex(buffer);

  // Never execute macros or formulas; read cell data safely in staging
  const workbook = XLSX.read(buffer, {
    type: "array",
    bookVBA: false,
    cellFormula: false,
    cellHTML: false,
    cellDates: false,
  });

  const availableSheets = workbook.SheetNames ?? [];
  if (availableSheets.length === 0) {
    throw new Error("File spreadsheet kosong atau tidak memiliki worksheet.");
  }

  const targetSheetName =
    availableSheets.find(
      (s) => s.trim().toLowerCase() === profile.sheetName.trim().toLowerCase()
    ) ?? availableSheets[0];

  const worksheet = workbook.Sheets[targetSheetName];
  if (!worksheet) {
    throw new Error(`Worksheet "${targetSheetName}" tidak dapat dibaca.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: "",
    blankrows: false,
    raw: true,
  });

  const headerIdx = Math.max(0, profile.headerRow - 1);
  const dataStartIdx = Math.max(headerIdx + 1, profile.dataStartRow - 1);

  const headerCells = matrix[headerIdx] ?? [];
  const detectedHeaders = headerCells
    .map((h) => String(h ?? "").trim())
    .filter((h) => h.length > 0);
  const headerIndex = buildHeaderIndex(headerCells);
  const mapping: ExcelColumnMapping = profile.columnMapping;

  const rows: ExcelStagedCanonicalRow[] = [];

  for (let r = dataStartIdx; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    if (isRowEmpty(cells)) continue;

    const rawRow: Record<string, string> = {};
    headerCells.forEach((h, idx) => {
      const label = String(h ?? "").trim();
      if (label) rawRow[label] = String(cells[idx] ?? "").trim();
    });

    rows.push({
      rowNumber: r + 1,
      workItemCode: String(readMappedCell(cells, headerIndex, mapping.workItemCode)).trim(),
      equipmentOrTag: String(readMappedCell(cells, headerIndex, mapping.equipmentOrTag)).trim(),
      description: String(readMappedCell(cells, headerIndex, mapping.description)).trim(),
      contractQty: parseOptionalNumber(readMappedCell(cells, headerIndex, mapping.contractQty)),
      qtyDone: parseOptionalNumber(readMappedCell(cells, headerIndex, mapping.qtyDone)),
      uom: String(readMappedCell(cells, headerIndex, mapping.uom)).trim(),
      date: normalizeDateValue(readMappedCell(cells, headerIndex, mapping.date)),
      remarks: String(readMappedCell(cells, headerIndex, mapping.remarks)).trim(),
      rawRow,
    });
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    extension,
    checksumSha256,
    sheetUsed: targetSheetName,
    availableSheets,
    detectedHeaders,
    rows,
  };
}

/** Generates a clean sample `.xlsx` workbook matching the selected Import Profile for testing. */
export function downloadSampleWorkbookForProfile(profile: ParsedExcelImportProfileInput) {
  const m = profile.columnMapping;
  const header = [
    m.workItemCode,
    m.equipmentOrTag,
    m.description,
    m.contractQty,
    m.qtyDone,
    m.uom,
    m.date,
    m.remarks,
  ];
  const today = new Date().toISOString().slice(0, 10);
  const sampleRows = [
    header,
    ["WI-SCF-001", "V-101", "Erection tubular scaffold tower V-101", 120, 45, "m2", today, "Progress minggu 1"],
    ["WI-INS-001", "LINE-4IN-02", "Rockwool 50mm + Aluminium Cladding", 80, 30, "m2", today, "Area Process Unit 100"],
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, profile.sheetName || "Progress");
  XLSX.writeFile(wb, `sample-${profile.sheetName || "progress"}.xlsx`);
}
