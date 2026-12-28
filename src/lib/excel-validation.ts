/**
 * Controlled Excel Import — Stage 3 (Validation) & Stage 4 (Preview & Commit Gate)
 * Ref PRD 4.5 / SCRUM-73.
 *
 * Pure module (zero imports) so `node --experimental-strip-types --test` can execute
 * unit tests directly on Windows and Linux without path-alias loaders.
 */

export const excelOverrunClassificationValues = [
  "none",
  "revised_quantity",
  "variation",
  "approved_overrun",
  "measurement_adjustment",
  "correction",
] as const;

export type ExcelOverrunClassification = (typeof excelOverrunClassificationValues)[number];

export const EXCEL_OVERRUN_CLASSIFICATION_LABELS: Record<ExcelOverrunClassification, string> = {
  none: "— Pilih Klasifikasi Overrun —",
  revised_quantity: "Revised Quantity",
  variation: "Variation",
  approved_overrun: "Approved Overrun",
  measurement_adjustment: "Measurement Adjustment",
  correction: "Correction",
};

export type ExcelOverrunPolicy = "warn_and_classify" | "block_overrun";

export interface ExcelValidationRowInput {
  rowNumber: number;
  workItemCode: string;
  equipmentOrTag: string;
  description: string;
  contractQty: number | null;
  qtyDone: number | null;
  rawQtyDone?: string;
  uom: string;
  date: string;
  remarks: string;
}

export interface ExcelValidationWorkItemRef {
  id: string;
  itemCode: string;
  description: string;
  uom: string;
  contractQty: number;
  status?: "active" | "completed" | "on_hold";
  existingApprovedQty?: number;
  existingPendingQty?: number;
}

export type ExcelInvalidCode =
  | "missing_required_field"
  | "work_item_not_found"
  | "work_item_on_hold"
  | "invalid_qty"
  | "invalid_date"
  | "duplicate_row"
  | "overrun_blocked";

export type ExcelWarningCode = "qty_overrun" | "uom_mismatch";

export interface ExcelValidationIssue<C extends string = string> {
  code: C;
  message: string;
}

export type ExcelRowValidationStatus = "valid" | "warning" | "invalid";

export interface ValidatedExcelStagedRow extends ExcelValidationRowInput {
  normalizedWorkItemCode: string;
  matchedWorkItem: ExcelValidationWorkItemRef | null;
  status: ExcelRowValidationStatus;
  errors: ExcelValidationIssue<ExcelInvalidCode>[];
  warnings: ExcelValidationIssue<ExcelWarningCode>[];
  existingCumulativeQty: number;
  projectedCumulativeQty: number | null;
  overrunQty: number;
  requiresOverrunClassification: boolean;
  overrunClassification: ExcelOverrunClassification;
  isOverrunClassified: boolean;
}

export interface ExcelBatchValidationSummary {
  totalRows: number;
  validCount: number;
  warningCount: number;
  invalidCount: number;
  overrunWarningCount: number;
  uomMismatchCount: number;
  unclassifiedOverrunCount: number;
  canCommit: boolean;
  commitHoldReasons: string[];
  rows: ValidatedExcelStagedRow[];
}

export interface ValidateStagedImportOptions {
  overrunPolicy?: ExcelOverrunPolicy;
  classificationsByRow?: Readonly<Record<number, ExcelOverrunClassification | undefined>>;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function safePositive(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Evaluates staged spreadsheet rows against active project Work Items & Calculation Rule:
 * - Invalid: missing mandatory fields (`workItemCode`, `qtyDone`, `date`), `qtyDone <= 0` / `NaN`,
 *   invalid date, unknown Work Item (or `on_hold`), duplicate Work Item row in batch,
 *   or overrun when `overrunPolicy === "block_overrun"`.
 * - Warning: projected cumulative `qty` exceeds `Contract Qty` (under `warn_and_classify`)
 *   or `UOM` differs from the contract Work Item's `UOM`.
 * - Commit Gate: holds commit whenever `totalRows === 0`, `invalidCount > 0`, or any overrun
 *   warning row has not been classified (`unclassifiedOverrunCount > 0`).
 */
export function validateStagedImportRows(
  rows: readonly ExcelValidationRowInput[],
  workItems: readonly ExcelValidationWorkItemRef[],
  options: ValidateStagedImportOptions = {}
): ExcelBatchValidationSummary {
  const overrunPolicy: ExcelOverrunPolicy = options.overrunPolicy ?? "warn_and_classify";
  const classificationsByRow = options.classificationsByRow ?? {};

  const workItemByCode = new Map<string, ExcelValidationWorkItemRef>();
  for (const item of workItems) {
    const key = item.itemCode.trim().toUpperCase();
    if (key) {
      workItemByCode.set(key, item);
    }
  }

  const firstSeenRowByCode = new Map<string, number>();

  const validatedRows: ValidatedExcelStagedRow[] = rows.map((row) => {
    const errors: ExcelValidationIssue<ExcelInvalidCode>[] = [];
    const warnings: ExcelValidationIssue<ExcelWarningCode>[] = [];

    const trimmedCode = row.workItemCode.trim();
    const normalizedCode = trimmedCode.toUpperCase();
    const trimmedDate = row.date.trim();
    const trimmedUom = row.uom.trim();
    const rawQtyStr = row.rawQtyDone !== undefined ? row.rawQtyDone.trim() : undefined;

    // 1. Mandatory fields check
    if (!normalizedCode) {
      errors.push({
        code: "missing_required_field",
        message: "Field wajib kosong: Work Item Code wajib diisi.",
      });
    }

    const isQtyBlank =
      rawQtyStr !== undefined ? rawQtyStr.length === 0 : row.qtyDone === null;

    if (isQtyBlank) {
      errors.push({
        code: "missing_required_field",
        message: "Field wajib kosong: Qty Done wajib diisi.",
      });
    } else if (row.qtyDone === null || !Number.isFinite(row.qtyDone)) {
      errors.push({
        code: "invalid_qty",
        message: `Qty Done "${rawQtyStr ?? "NaN"}" bukan angka valid (NaN).`,
      });
    } else if (row.qtyDone <= 0) {
      errors.push({
        code: "invalid_qty",
        message: `Qty Done (${row.qtyDone}) harus lebih besar dari 0.`,
      });
    }

    if (!trimmedDate) {
      errors.push({
        code: "missing_required_field",
        message: "Field wajib kosong: Date (tanggal) wajib diisi.",
      });
    } else if (!isValidIsoCalendarDate(trimmedDate)) {
      errors.push({
        code: "invalid_date",
        message: `Format tanggal "${trimmedDate}" tidak valid (gunakan YYYY-MM-DD atau DD/MM/YYYY).`,
      });
    }

    // 2. Duplicate row check within staged batch
    if (normalizedCode) {
      const previousRow = firstSeenRowByCode.get(normalizedCode);
      if (previousRow !== undefined) {
        errors.push({
          code: "duplicate_row",
          message: `Duplikat baris: Work Item [${normalizedCode}] sudah muncul pada baris #${previousRow}.`,
        });
      } else {
        firstSeenRowByCode.set(normalizedCode, row.rowNumber);
      }
    }

    // 3. Work Item existence & status check
    const matchedWorkItem = normalizedCode ? (workItemByCode.get(normalizedCode) ?? null) : null;
    if (normalizedCode && !matchedWorkItem) {
      errors.push({
        code: "work_item_not_found",
        message: `Work Item [${normalizedCode}] tidak ditemukan pada WBS proyek aktif.`,
      });
    } else if (matchedWorkItem?.status === "on_hold") {
      errors.push({
        code: "work_item_on_hold",
        message: `Work Item [${matchedWorkItem.itemCode}] berstatus On Hold dan tidak menerima progress.`,
      });
    }

    // 4. UOM mismatch & Overrun warnings
    const existingCumulativeQty = matchedWorkItem
      ? round2(
          safePositive(matchedWorkItem.existingApprovedQty) +
            safePositive(matchedWorkItem.existingPendingQty)
        )
      : 0;

    const validPositiveQty =
      row.qtyDone !== null && Number.isFinite(row.qtyDone) && row.qtyDone > 0
        ? row.qtyDone
        : null;

    let projectedCumulativeQty: number | null = null;
    let overrunQty = 0;
    let requiresOverrunClassification = false;
    let overrunClassification: ExcelOverrunClassification = "none";
    let isOverrunClassified = false;

    if (matchedWorkItem) {
      if (
        trimmedUom.length > 0 &&
        trimmedUom.toLowerCase() !== matchedWorkItem.uom.trim().toLowerCase()
      ) {
        warnings.push({
          code: "uom_mismatch",
          message: `Mismatch UOM: spreadsheet "${trimmedUom}" ≠ kontrak "${matchedWorkItem.uom}".`,
        });
      }

      if (validPositiveQty !== null) {
        projectedCumulativeQty = round2(existingCumulativeQty + validPositiveQty);
        if (
          matchedWorkItem.contractQty > 0 &&
          projectedCumulativeQty > matchedWorkItem.contractQty
        ) {
          overrunQty = round2(projectedCumulativeQty - matchedWorkItem.contractQty);

          if (overrunPolicy === "block_overrun") {
            errors.push({
              code: "overrun_blocked",
              message: `Overrun diblokir aturan proyek: kumulatif ${projectedCumulativeQty} ${matchedWorkItem.uom} > Contract Qty ${matchedWorkItem.contractQty} ${matchedWorkItem.uom} (+${overrunQty} ${matchedWorkItem.uom}).`,
            });
          } else {
            warnings.push({
              code: "qty_overrun",
              message: `Melampaui Contract Qty: kumulatif ${projectedCumulativeQty} ${matchedWorkItem.uom} > kontrak ${matchedWorkItem.contractQty} ${matchedWorkItem.uom} (+${overrunQty} ${matchedWorkItem.uom}).`,
            });
            requiresOverrunClassification = true;
            const chosen = classificationsByRow[row.rowNumber] ?? "none";
            if (chosen !== "none") {
              overrunClassification = chosen;
              isOverrunClassified = true;
            }
          }
        }
      }
    }

    const status: ExcelRowValidationStatus =
      errors.length > 0 ? "invalid" : warnings.length > 0 ? "warning" : "valid";

    return {
      ...row,
      normalizedWorkItemCode: normalizedCode,
      matchedWorkItem,
      status,
      errors,
      warnings,
      existingCumulativeQty,
      projectedCumulativeQty,
      overrunQty,
      requiresOverrunClassification,
      overrunClassification,
      isOverrunClassified,
    };
  });

  let validCount = 0;
  let warningCount = 0;
  let invalidCount = 0;
  let overrunWarningCount = 0;
  let uomMismatchCount = 0;
  let unclassifiedOverrunCount = 0;

  for (const r of validatedRows) {
    if (r.status === "valid") validCount += 1;
    else if (r.status === "warning") warningCount += 1;
    else invalidCount += 1;

    if (r.warnings.some((w) => w.code === "qty_overrun")) {
      overrunWarningCount += 1;
    }
    if (r.warnings.some((w) => w.code === "uom_mismatch")) {
      uomMismatchCount += 1;
    }
    if (r.status === "warning" && r.requiresOverrunClassification && !r.isOverrunClassified) {
      unclassifiedOverrunCount += 1;
    }
  }

  const commitHoldReasons: string[] = [];
  if (validatedRows.length === 0) {
    commitHoldReasons.push("Belum ada baris data di area staging untuk divalidasi.");
  }
  if (invalidCount > 0) {
    commitHoldReasons.push(
      `Terdapat ${invalidCount} baris Invalid yang harus diperbaiki terlebih dahulu (kebijakan atomik: tanpa commit parsial).`
    );
  }
  if (unclassifiedOverrunCount > 0) {
    commitHoldReasons.push(
      `Terdapat ${unclassifiedOverrunCount} baris Warning Overrun yang belum dipilih klasifikasi overrun-nya.`
    );
  }

  const canCommit =
    validatedRows.length > 0 && invalidCount === 0 && unclassifiedOverrunCount === 0;

  return {
    totalRows: validatedRows.length,
    validCount,
    warningCount,
    invalidCount,
    overrunWarningCount,
    uomMismatchCount,
    unclassifiedOverrunCount,
    canCommit,
    commitHoldReasons,
    rows: validatedRows,
  };
}

export interface PreparedExcelProgressEntry {
  rowNumber: number;
  workItemId: string;
  itemCode: string;
  periodLabel: string;
  entryDate: string;
  qtyThisPeriod: number;
  evidenceUrl: string | null;
  remarks: string | null;
  overrunClassification: ExcelOverrunClassification;
  status: "submitted";
}

export interface AtomicBatchCommitPlan {
  summary: ExcelBatchValidationSummary;
  entries: PreparedExcelProgressEntry[];
}

/**
 * Stage 5 Atomic Pre-Commit Planner (SCRUM-74):
 * Guarantees all-or-nothing batch semantics (if even 1 row is invalid or 1 overrun row
 * is unclassified, throws an error so 0 rows are committed) and forces every resulting
 * progress entry to status `"submitted"` (never auto-approved).
 */
export function prepareAtomicBatchCommitPlan(
  rows: readonly ExcelValidationRowInput[],
  workItems: readonly ExcelValidationWorkItemRef[],
  params: {
    periodLabel: string;
    evidenceUrl?: string | null;
    overrunPolicy?: ExcelOverrunPolicy;
    classificationsByRow?: Readonly<Record<number, ExcelOverrunClassification | undefined>>;
  }
): AtomicBatchCommitPlan {
  const periodLabel = params.periodLabel.trim();
  if (periodLabel.length < 2) {
    throw new Error("Label periode wajib diisi minimal 2 karakter (mis. W52-2026).");
  }

  const summary = validateStagedImportRows(rows, workItems, {
    overrunPolicy: params.overrunPolicy,
    classificationsByRow: params.classificationsByRow,
  });

  if (!summary.canCommit) {
    const firstInvalid = summary.rows.find((r) => r.status === "invalid");
    const firstUnclassified = summary.rows.find(
      (r) => r.status === "warning" && r.requiresOverrunClassification && !r.isOverrunClassified
    );

    if (firstInvalid) {
      const detail = firstInvalid.errors[0]?.message ?? "Baris tidak valid.";
      throw new Error(
        `Commit atomik dibatalkan (tidak ada commit parsial): Baris #${firstInvalid.rowNumber} gagal validasi — ${detail}`
      );
    }
    if (firstUnclassified) {
      throw new Error(
        `Commit atomik dibatalkan: Baris #${firstUnclassified.rowNumber} [${firstUnclassified.normalizedWorkItemCode}] mengalami overrun dan wajib dipilih klasifikasinya.`
      );
    }
    throw new Error(
      summary.commitHoldReasons[0] ?? "Commit atomik dibatalkan: batch belum memenuhi syarat validasi."
    );
  }

  const normalizedEvidence =
    params.evidenceUrl && params.evidenceUrl.trim().length > 0 ? params.evidenceUrl.trim() : null;

  const entries: PreparedExcelProgressEntry[] = summary.rows.map((row) => {
    if (!row.matchedWorkItem || row.qtyDone === null || row.qtyDone <= 0) {
      throw new Error(
        `Commit atomik dibatalkan: Baris #${row.rowNumber} tidak memiliki Work Item atau Qty valid.`
      );
    }

    return {
      rowNumber: row.rowNumber,
      workItemId: row.matchedWorkItem.id,
      itemCode: row.matchedWorkItem.itemCode,
      periodLabel,
      entryDate: row.date.trim(),
      qtyThisPeriod: row.qtyDone,
      evidenceUrl: normalizedEvidence,
      remarks: row.remarks.trim() ? row.remarks.trim() : null,
      overrunClassification: row.requiresOverrunClassification
        ? row.overrunClassification
        : "none",
      status: "submitted",
    };
  });

  return { summary, entries };
}
