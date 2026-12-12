/**
 * QA/QC register metrics (SCRUM-59/60). Pure module so it can be unit-tested with node --test.
 */

export interface QaMetricRecord {
  recordType: string;
  discipline: string;
  result: string;
  clientApproval: string;
}

export interface QaPassRate {
  /** RFI with a final result (pending excluded). */
  evaluated: number;
  passed: number;
  conditional: number;
  failed: number;
  reInspection: number;
  /** passed / evaluated in %, 1 decimal; null when nothing has been evaluated yet. */
  rate: number | null;
}

/**
 * Pass rate dihitung otomatis dari hasil inspeksi (SCRUM-60):
 * hanya Inspection Request (RFI) yang sudah diperiksa (result bukan pending);
 * passed ÷ diperiksa. Conditional, failed dan re-inspection dihitung tidak lolos.
 * NCR tidak ikut karena bukan inspeksi.
 */
export function computeQaPassRate(records: Pick<QaMetricRecord, "recordType" | "result">[]): QaPassRate {
  const rfi = records.filter((r) => r.recordType === "inspection" && r.result !== "pending");
  const count = (result: string) => rfi.filter((r) => r.result === result).length;
  const passed = count("passed");
  return {
    evaluated: rfi.length,
    passed,
    conditional: count("conditional"),
    failed: count("failed"),
    reInspection: count("re_inspection"),
    rate: rfi.length > 0 ? Math.round((passed / rfi.length) * 1000) / 10 : null,
  };
}

export interface QaClientApprovalSummary {
  /** Records that need client approval (status not "na"). */
  required: number;
  approved: number;
  rejected: number;
  pending: number;
  /** approved / required in %, 1 decimal; null when none require approval. */
  rate: number | null;
}

export function summarizeClientApproval(records: Pick<QaMetricRecord, "clientApproval">[]): QaClientApprovalSummary {
  const required = records.filter((r) => r.clientApproval !== "na");
  const approved = required.filter((r) => r.clientApproval === "approved").length;
  return {
    required: required.length,
    approved,
    rejected: required.filter((r) => r.clientApproval === "rejected").length,
    pending: required.filter((r) => r.clientApproval === "pending").length,
    rate: required.length > 0 ? Math.round((approved / required.length) * 1000) / 10 : null,
  };
}

export interface QaDisciplineSummary {
  discipline: string;
  passRate: number | null;
  rfiCount: number;
  ncrCount: number;
  /** NCR, or RFI failed / waiting for re-inspection: still needs corrective action. */
  openIssues: number;
  pending: number;
}

/** True when the record still needs corrective action (open NCR / failed / re-inspection). */
export function isOpenQaIssue(record: Pick<QaMetricRecord, "recordType" | "result">): boolean {
  if (record.result === "failed" || record.result === "re_inspection") return true;
  return record.recordType === "ncr" && record.result !== "passed";
}

/** Register summary per discipline, in the order of `disciplines` (unknown disciplines appended). */
export function summarizeQaByDiscipline(
  records: QaMetricRecord[],
  disciplines: readonly string[]
): QaDisciplineSummary[] {
  const order = [...disciplines];
  for (const r of records) if (!order.includes(r.discipline)) order.push(r.discipline);
  return order.map((discipline) => {
    const rows = records.filter((r) => r.discipline === discipline);
    return {
      discipline,
      passRate: computeQaPassRate(rows).rate,
      rfiCount: rows.filter((r) => r.recordType === "inspection").length,
      ncrCount: rows.filter((r) => r.recordType === "ncr").length,
      openIssues: rows.filter(isOpenQaIssue).length,
      pending: rows.filter((r) => r.result === "pending").length,
    };
  });
}
