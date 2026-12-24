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

/**
 * Aturan tata letak untuk sheet client yang bukan tabel datar. Disimpan di dalam jsonb
 * `column_mapping` (key `layout`), jadi tidak memerlukan kolom baru.
 */
export const excelLayoutSchema = z.object({
  /** `numeric_code`: hanya baris bernomor urut yang dianggap item; judul seksi dan subtotal dilewati. */
  itemRows: z.enum(["all", "numeric_code"]).default("all"),
  /** Lewati item yang tidak punya progress pada periode ini. */
  skipZeroQty: z.boolean().default(false),
  /** Awalan dan jumlah digit untuk menyamakan nomor di Excel dengan Item Code di WBS (7 -> INS-007). */
  codePrefix: z.string().trim().max(20, "Awalan kode maksimal 20 karakter.").default(""),
  codePadLength: z.coerce.number().int().min(0).max(8, "Jumlah digit kode maksimal 8.").default(0),
});

export type ExcelLayout = z.output<typeof excelLayoutSchema>;

export const DEFAULT_EXCEL_LAYOUT: ExcelLayout = {
  itemRows: "all",
  skipZeroQty: false,
  codePrefix: "",
  codePadLength: 0,
};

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
    layout: excelLayoutSchema.default(DEFAULT_EXCEL_LAYOUT),
  })
  .refine((data) => data.dataStartRow > data.headerRow, {
    message: "Baris mulai data (dataStartRow) harus lebih besar dari baris header (headerRow).",
    path: ["dataStartRow"],
  });

export type ExcelImportProfileInput = z.input<typeof excelImportProfileInputSchema>;
export type ParsedExcelImportProfileInput = z.output<typeof excelImportProfileInputSchema>;

/** Template datar bawaan ESTIMA, sama dengan "Contoh workbook import" di halaman Export. */
export const STANDARD_TEMPLATE_PROFILE: ParsedExcelImportProfileInput = {
  name: "Template Standar ESTIMA",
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
  layout: DEFAULT_EXCEL_LAYOUT,
};

/**
 * Reference Template #1 (Project Shell), mengikuti sheet mingguan WP-n pada workbook
 * "Quantity Progress Sheet Insulation". Hanya ditawarkan untuk proyek Shell; proyek lain
 * membuat profilnya sendiri dari halaman Excel Integration.
 *
 * Judul "QTY" muncul empat kali di sheet itu, jadi kolom dirujuk dengan hurufnya.
 */
export const PROJECT_SHELL_REFERENCE_PROFILE: ParsedExcelImportProfileInput = {
  name: "Project Shell — Progress Insulation",
  version: "v2.0",
  sheetName: "WP-*",
  headerRow: 9,
  dataStartRow: 12,
  dateFormat: "YYYY-MM-DD",
  columnMapping: {
    workItemCode: "[A]",
    equipmentOrTag: "",
    description: "[B]+[C]",
    contractQty: "[E]",
    qtyDone: "[K]",
    uom: "[D]",
    date: "[A6]",
    remarks: "[Q]",
  },
  layout: {
    itemRows: "numeric_code",
    skipZeroQty: true,
    codePrefix: "INS-",
    codePadLength: 3,
  },
};

/** Preset Shell hanya berlaku untuk proyek yang kode, nama, atau client-nya memuat kata "Shell". */
export function isShellProject(project: { code: string; name: string; client: string }): boolean {
  return /\bshell\b/i.test(`${project.code} ${project.name} ${project.client}`.replace(/[_-]/g, " "));
}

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
  layout: ExcelLayout;
  createdAt: string;
  updatedAt: string;
}

export function normalizeColumnMapping(raw: unknown): ExcelColumnMapping {
  const parsed = excelColumnMappingSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  return { ...STANDARD_TEMPLATE_PROFILE.columnMapping };
}

/** Profil lama belum punya `layout`; perlakukan sebagai tabel datar. */
export function normalizeExcelLayout(rawMapping: unknown): ExcelLayout {
  const raw = (rawMapping as { layout?: unknown } | null)?.layout;
  const parsed = excelLayoutSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { ...DEFAULT_EXCEL_LAYOUT };
}

/**
 * Canonical staged row produced by Stage 1–2 (Upload + Profile Column Mapping)
 * in `/excel-integration`. Strictly kept in client staging until committed (SCRUM-72).
 */
export interface ExcelStagedCanonicalRow {
  rowNumber: number;
  /** Judul seksi terdekat di atas baris ini, misalnya "PIPING". */
  section: string;
  workItemCode: string;
  equipmentOrTag: string;
  description: string;
  contractQty: number | null;
  qtyDone: number | null;
  uom: string;
  date: string;
  remarks: string;
  rawRow: Record<string, string>;
}

export interface ExcelStagingResult {
  fileName: string;
  fileSizeBytes: number;
  extension: ".xlsx" | ".xls" | ".csv";
  checksumSha256: string;
  sheetUsed: string;
  availableSheets: string[];
  /** Sheet yang cocok dengan profil, misalnya WP-41 s.d. WP-44 untuk pola "WP-*". */
  matchingSheets: string[];
  detectedHeaders: string[];
  /** Field profil yang kolomnya tidak ditemukan pada baris header. */
  missingFields: (keyof ExcelColumnMapping)[];
  skippedRows: { nonItem: number; zeroQty: number };
  rows: ExcelStagedCanonicalRow[];
}
