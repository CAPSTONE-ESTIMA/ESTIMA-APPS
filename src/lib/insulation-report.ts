/**
 * Periods and quantity allocation for the Quantity Progress Sheet Insulation export (SCRUM-86).
 * Pure module (no imports) so it can be unit-tested with node --test.
 *
 * Periods follow the client workbook: weeks are 7-day blocks counted from the project
 * start date (W-1, W-2, … numbered across the whole project), and a report month is
 * 4 weeks / 28 days (M-1 = W-1..W-4, M-2 = W-5..W-8, …).
 */

export const DAYS_PER_WEEK = 7;
export const WEEKS_PER_MONTH = 4;
export const MAX_REPORT_PERIODS = 260;

export type ReportPeriodType = "week" | "month";

const DAY_MS = 86_400_000;

/** Parse YYYY-MM-DD as a UTC date (no timezone drift when written to Excel). */
export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export interface ReportWeek {
  /** Global week number from project start (W-1 = first week). */
  index: number;
  start: Date;
  end: Date;
  /** The 7 dates D-1..D-7 as YYYY-MM-DD. */
  days: string[];
}

export interface ReportPeriod {
  type: ReportPeriodType;
  index: number;
  start: Date;
  end: Date;
  /** 1 week for a weekly report, 4 weeks for a monthly report. */
  weeks: ReportWeek[];
  /** Month number (M-n) that contains this period. */
  monthIndex: number;
}

export function reportWeek(projectStart: Date, index: number): ReportWeek {
  const start = addDays(projectStart, (index - 1) * DAYS_PER_WEEK);
  const days = Array.from({ length: DAYS_PER_WEEK }, (_, i) => toIsoDate(addDays(start, i)));
  return { index, start, end: addDays(start, DAYS_PER_WEEK - 1), days };
}

export function reportPeriod(projectStart: Date, type: ReportPeriodType, index: number): ReportPeriod {
  if (!Number.isInteger(index) || index < 1 || index > MAX_REPORT_PERIODS) {
    throw new Error("Periode laporan tidak valid.");
  }
  if (type === "week") {
    const week = reportWeek(projectStart, index);
    return {
      type,
      index,
      start: week.start,
      end: week.end,
      weeks: [week],
      monthIndex: Math.ceil(index / WEEKS_PER_MONTH),
    };
  }
  const firstWeek = (index - 1) * WEEKS_PER_MONTH + 1;
  const weeks = Array.from({ length: WEEKS_PER_MONTH }, (_, i) => reportWeek(projectStart, firstWeek + i));
  return { type, index, start: weeks[0].start, end: weeks[weeks.length - 1].end, weeks, monthIndex: index };
}

/** Number of weeks/months elapsed from project start up to `until` (at least 1). */
export function countReportPeriods(projectStart: Date, until: Date, type: ReportPeriodType): number {
  const days = Math.floor((until.getTime() - projectStart.getTime()) / DAY_MS);
  if (days < 0) return 1;
  const size = type === "week" ? DAYS_PER_WEEK : DAYS_PER_WEEK * WEEKS_PER_MONTH;
  return Math.min(MAX_REPORT_PERIODS, Math.floor(days / size) + 1);
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** "MAY 01" — the date style used in the client's PERIOD FROM … TO … header. */
export function formatSheetDate(date: Date): string {
  return `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function periodHeader(period: { start: Date; end: Date }, withYear = false): string {
  const base = `PERIOD FROM ( ${formatSheetDate(period.start)} ) TO ( ${formatSheetDate(period.end)} )`;
  return withYear ? `${base} - ${period.end.getUTCFullYear()}` : base;
}

/** Normalise a work item UoM ("M2", "m²", "sqm", "pcs", "EA") to a comparable key. */
export function normalizeUom(uom: string | null | undefined): "m2" | "m" | "m3" | "ea" | "lot" | "other" {
  const text = (uom ?? "").toLowerCase().replace(/\s+/g, "").replace("²", "2").replace("³", "3");
  if (["m2", "sqm", "sq.m", "m^2"].includes(text)) return "m2";
  if (["m", "lm", "meter", "mtr", "m'"].includes(text)) return "m";
  if (["m3", "cum", "m^3"].includes(text)) return "m3";
  if (["ea", "pcs", "pc", "unit", "nos", "set"].includes(text)) return "ea";
  if (text === "lot" || text === "ls") return "lot";
  return "other";
}

/**
 * Convert an approved progress quantity (in the Work Item UoM) to the unit the sheet
 * uses for that row: metres for pipe/fittings, EA for valves, M² for equipment.
 * A pipe row reported in M² is converted back to metres with the surface factor.
 */
export function toSheetQuantity(
  qty: number,
  workItemUom: string | null | undefined,
  row: { sheetUnit: "m" | "ea" | "m2"; factor: number }
): number {
  const uom = normalizeUom(workItemUom);
  if (row.sheetUnit !== "m2" && uom === "m2" && row.factor > 0) return qty / row.factor;
  if (row.sheetUnit === "m2" && (uom === "m" || uom === "ea") && row.factor > 0) return qty * row.factor;
  return qty;
}

export interface AllocationRow {
  id: string;
  workItemId: string | null;
  /** Weight used to split a shared Work Item between rows (contract M²). */
  weight: number;
}

/**
 * Share of each row in its Work Item's progress. Rows linked to the same Work Item split
 * it proportionally to their contract M² (equally when all weights are 0).
 */
export function allocationShares(rows: AllocationRow[]): Map<string, number> {
  const byWorkItem = new Map<string, AllocationRow[]>();
  for (const row of rows) {
    if (!row.workItemId) continue;
    const list = byWorkItem.get(row.workItemId) ?? [];
    list.push(row);
    byWorkItem.set(row.workItemId, list);
  }
  const shares = new Map<string, number>();
  for (const list of byWorkItem.values()) {
    const total = list.reduce((sum, r) => sum + Math.max(0, r.weight), 0);
    for (const row of list) {
      shares.set(row.id, total > 0 ? Math.max(0, row.weight) / total : 1 / list.length);
    }
  }
  return shares;
}

export interface ApprovedEntry {
  workItemId: string;
  entryDate: string;
  qty: number;
  uom: string | null;
  status: string;
}

export interface RowQuantities {
  /** Sheet-unit quantity per date (YYYY-MM-DD) inside the report period. */
  daily: Record<string, number>;
  /** Cumulative M² approved before the period start. */
  previousM2: number;
}

/**
 * Daily quantities per row for the period plus the approved M² before it.
 * Only `approved` entries count (Diajukan / Ditolak are ignored).
 */
export function rowQuantities(
  rows: (AllocationRow & { sheetUnit: "m" | "ea" | "m2"; factor: number })[],
  entries: ApprovedEntry[],
  periodStart: string,
  periodEnd: string
): Map<string, RowQuantities> {
  const shares = allocationShares(rows);
  const result = new Map<string, RowQuantities>();
  for (const row of rows) result.set(row.id, { daily: {}, previousM2: 0 });

  for (const entry of entries) {
    if (entry.status !== "approved" || !Number.isFinite(entry.qty)) continue;
    for (const row of rows) {
      if (row.workItemId !== entry.workItemId) continue;
      const share = shares.get(row.id) ?? 0;
      if (share <= 0) continue;
      const qty = toSheetQuantity(entry.qty, entry.uom, row) * share;
      const bucket = result.get(row.id)!;
      if (entry.entryDate < periodStart) {
        bucket.previousM2 += qty * row.factor;
      } else if (entry.entryDate <= periodEnd) {
        bucket.daily[entry.entryDate] = (bucket.daily[entry.entryDate] ?? 0) + qty;
      }
    }
  }
  return result;
}
