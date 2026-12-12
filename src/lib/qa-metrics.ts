/**
 * QA/QC register metrics (SCRUM-59/60). Pure module so it can be unit-tested with node --test.
 */

export interface QaMetricRecord {
  recordType: string;
  discipline: string;
  result: string;
  clientApproval: string;
}

export interface QaDisciplineSummary {
  discipline: string;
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
      rfiCount: rows.filter((r) => r.recordType === "inspection").length,
      ncrCount: rows.filter((r) => r.recordType === "ncr").length,
      openIssues: rows.filter(isOpenQaIssue).length,
      pending: rows.filter((r) => r.result === "pending").length,
    };
  });
}
