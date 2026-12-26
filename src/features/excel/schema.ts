import { z } from "zod";

export const excelColumnMappingSchema = z.object({
  workItemCode: z.string().trim().min(1, "Kolom Work Item / TAG NO wajib dipetakan."),
  equipmentOrTag: z.string().trim().default("Equipment No"),
  description: z.string().trim().default("Description"),
  contractQty: z.string().trim().default("Contract Qty"),
  qtyDone: z.string().trim().min(1, "Kolom Qty Done wajib dipetakan."),
  uom: z.string().trim().default("UOM"),
  date: z.string().trim().default("Date"),
  remarks: z.string().trim().default("Remarks"),
});

export type ExcelColumnMapping = z.infer<typeof excelColumnMappingSchema>;

export const EXCEL_DATE_FORMAT_OPTIONS = [
  "YYYY-MM-DD",
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "DD-MMM-YYYY",
] as const;

export const excelImportProfileInputSchema = z
  .object({
    name: z.string().trim().min(2, "Nama profil mapping minimal 2 karakter.").max(120),
    version: z.string().trim().min(1, "Versi template wajib diisi.").max(30).default("v1.0"),
    sheetName: z.string().trim().min(1, "Nama sheet wajib diisi.").max(80).default("Progress"),
    headerRow: z.coerce.number().int().min(1, "Header row minimal baris 1.").max(50),
    dataStartRow: z.coerce.number().int().min(2, "Data start row minimal baris 2.").max(100),
    dateFormat: z.string().trim().min(4, "Format tanggal wajib diisi.").max(30).default("YYYY-MM-DD"),
    columnMapping: excelColumnMappingSchema,
  })
  .refine((data) => data.dataStartRow > data.headerRow, {
    message: "Baris mulai data (dataStartRow) harus lebih besar dari baris header (headerRow).",
    path: ["dataStartRow"],
  });

export type ExcelImportProfileInput = z.input<typeof excelImportProfileInputSchema>;
export type ParsedExcelImportProfileInput = z.output<typeof excelImportProfileInputSchema>;

/**
 * Reference Template #1 from Proposal Subbab 3.3.4 (Project Shell).
 * Treated strictly as a configurable profile, never a hardcoded universal format,
 * and completely decoupled from project calculation rules.
 */
export const PROJECT_SHELL_REFERENCE_PROFILE: ParsedExcelImportProfileInput = {
  name: "Project Shell — Progress Reference",
  version: "v1.0",
  sheetName: "Progress",
  headerRow: 1,
  dataStartRow: 2,
  dateFormat: "YYYY-MM-DD",
  columnMapping: {
    workItemCode: "TAG NO",
    equipmentOrTag: "Equipment No",
    description: "Description",
    contractQty: "Contract Qty",
    qtyDone: "Qty Done",
    uom: "UOM",
    date: "Date",
    remarks: "Remarks",
  },
};

export interface ExcelImportProfileItem {
  id: string;
  projectId: string;
  name: string;
  version: string;
  sheetName: string;
  headerRow: number;
  dataStartRow: number;
  dateFormat: string;
  columnMapping: ExcelColumnMapping;
  createdAt: string;
  updatedAt: string;
}

export function normalizeColumnMapping(raw: unknown): ExcelColumnMapping {
  const parsed = excelColumnMappingSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return { ...PROJECT_SHELL_REFERENCE_PROFILE.columnMapping };
}

/**
 * Canonical staged row produced by Stage 1–2 (Upload + Profile Column Mapping)
 * in `/excel-integration`. Strictly kept in client staging until committed (SCRUM-72).
 */
export interface ExcelStagedCanonicalRow {
  rowNumber: number;
  workItemCode: string;
  equipmentOrTag: string;
  description: string;
  contractQty: number | null;
  qtyDone: number | null;
  rawQtyDone: string;
  uom: string;
  date: string;
  remarks: string;
  rawRow: Record<string, string>;
}

/** Work Item reference with current approved/pending cumulative quantities for Stage 3 validation (SCRUM-73). */
export interface ExcelWorkItemBaseline {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  contractQty: number;
  status: "active" | "completed" | "on_hold";
  existingApprovedQty: number;
  existingPendingQty: number;
}

export interface ExcelStagingResult {
  fileName: string;
  fileSizeBytes: number;
  extension: ".xlsx" | ".xls" | ".csv";
  checksumSha256: string;
  sheetUsed: string;
  availableSheets: string[];
  detectedHeaders: string[];
  rows: ExcelStagedCanonicalRow[];
}
