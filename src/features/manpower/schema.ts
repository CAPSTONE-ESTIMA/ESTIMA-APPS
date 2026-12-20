import { z } from "zod";

export const manpowerTradeValues = [
  "scaffolding",
  "insulation",
  "cladding",
  "qa_qc",
  "hse",
  "helper",
  "supervision",
] as const;
export type ManpowerTrade = (typeof manpowerTradeValues)[number];

export const manpowerStatusValues = [
  "active",
  "standby",
  "on_leave",
  "demobilized",
] as const;
export type ManpowerStatus = (typeof manpowerStatusValues)[number];

export const MANPOWER_TRADE_META: Record<ManpowerTrade, { label: string; badgeClass: string }> = {
  scaffolding: { label: "Scaffolding", badgeClass: "border-sky-200 bg-sky-50 text-sky-800" },
  insulation: { label: "Insulation", badgeClass: "border-orange-200 bg-orange-50 text-orange-800" },
  cladding: { label: "Cladding / Sheet Metal", badgeClass: "border-violet-200 bg-violet-50 text-violet-800" },
  qa_qc: { label: "QA/QC Inspector", badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800" },
  hse: { label: "HSE Officer", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  helper: { label: "Helper / Rigger", badgeClass: "border-slate-200 bg-slate-100 text-slate-700" },
  supervision: { label: "Supervision", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
};

export const MANPOWER_STATUS_META: Record<ManpowerStatus, { label: string; badgeClass: string }> = {
  active: { label: "Active (On Site)", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  standby: { label: "Standby", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
  on_leave: { label: "On Leave", badgeClass: "border-blue-200 bg-blue-50 text-blue-700" },
  demobilized: { label: "Demobilized", badgeClass: "border-slate-200 bg-slate-100 text-slate-600" },
};

export const manpowerInputSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, "Employee ID minimal 2 karakter.")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Gunakan huruf, angka, -, atau _."),
  fullName: z.string().trim().min(2, "Nama personel wajib diisi.").max(150),
  position: z.string().trim().min(2, "Jabatan wajib diisi.").max(120),
  trade: z.enum(manpowerTradeValues),
  crew: z.string().trim().min(2, "Crew / Tim wajib diisi.").max(100),
  certification: z.string().trim().max(160).optional().or(z.literal("")),
  certExpiry: z.string().trim().max(20).optional().or(z.literal("")),
  mobilizationDate: z.string().trim().max(20).optional().or(z.literal("")),
  regularHoursTotal: z.number().min(0).max(50000),
  overtimeHoursTotal: z.number().min(0).max(20000),
  status: z.enum(manpowerStatusValues),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type ManpowerInput = z.infer<typeof manpowerInputSchema>;

export interface ManpowerItem {
  id: string;
  projectId: string;
  employeeCode: string;
  fullName: string;
  position: string;
  trade: ManpowerTrade;
  crew: string;
  certification: string | null;
  certExpiry: string | null;
  mobilizationDate: string | null;
  regularHoursTotal: number;
  overtimeHoursTotal: number;
  status: ManpowerStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export const CERT_EXPIRING_SOON_DAYS = 30;

export type CertExpiryState = "none" | "valid" | "expiring_soon" | "expired";

export interface CertExpiryInfo {
  state: CertExpiryState;
  daysRemaining: number | null;
}

/**
 * Evaluates personnel certification expiry status using UTC calendar dates (SCRUM-64):
 * - expired: certExpiry < today
 * - expiring_soon: 0 <= daysRemaining <= CERT_EXPIRING_SOON_DAYS (30 days)
 * - valid: daysRemaining > 30
 */
export function getCertificationExpiryInfo(
  certExpiry: string | null | undefined,
  referenceDateIso?: string,
  warningWindowDays = CERT_EXPIRING_SOON_DAYS
): CertExpiryInfo {
  const raw = certExpiry?.trim();
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return { state: "none", daysRemaining: null };
  }
  const today = referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const [ey, em, ed] = raw.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const diffMs = Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td);
  const daysRemaining = Math.round(diffMs / 86_400_000);

  if (daysRemaining < 0) {
    return { state: "expired", daysRemaining };
  }
  if (daysRemaining <= warningWindowDays) {
    return { state: "expiring_soon", daysRemaining };
  }
  return { state: "valid", daysRemaining };
}

/**
 * Daily Timesheet schema (SCRUM-65):
 * Regular & overtime hours per personnel per date; non-negative and total <= 24 hrs/day.
 */
export const manpowerTimesheetInputSchema = z
  .object({
    manpowerId: z.string().trim().min(1, "Pilih personel terlebih dahulu."),
    workDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid (YYYY-MM-DD)."),
    regularHours: z.coerce
      .number()
      .finite("Jam regular harus berupa angka.")
      .min(0, "Jam regular tidak boleh negatif.")
      .max(24, "Jam regular maksimal 24 jam/hari."),
    overtimeHours: z.coerce
      .number()
      .finite("Jam overtime harus berupa angka.")
      .min(0, "Jam overtime tidak boleh negatif.")
      .max(24, "Jam overtime maksimal 24 jam/hari."),
    notes: z
      .string()
      .trim()
      .max(300, "Catatan maksimal 300 karakter.")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .refine((data) => data.regularHours + data.overtimeHours > 0, {
    message: "Total jam kerja (Regular + Overtime) harus lebih dari 0 jam.",
    path: ["regularHours"],
  })
  .refine((data) => data.regularHours + data.overtimeHours <= 24, {
    message: "Total jam kerja (Regular + Overtime) tidak boleh melebihi 24 jam/hari.",
    path: ["overtimeHours"],
  });

export type ManpowerTimesheetInput = z.input<typeof manpowerTimesheetInputSchema>;
export type ParsedManpowerTimesheetInput = z.output<typeof manpowerTimesheetInputSchema>;

export interface ManpowerTimesheetItem {
  id: string;
  projectId: string;
  manpowerId: string;
  employeeCode: string;
  fullName: string;
  crew: string;
  trade: ManpowerTrade;
  workDate: string;
  regularHours: number;
  overtimeHours: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
