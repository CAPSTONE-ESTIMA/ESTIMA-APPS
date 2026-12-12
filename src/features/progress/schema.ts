import { z } from "zod";
import { overrunClassificationValues, type OverrunClassification } from "@/lib/progress-overrun";

export { OVERRUN_CLASSIFICATION_LABELS, overrunClassificationValues } from "@/lib/progress-overrun";
export type { OverrunClassification } from "@/lib/progress-overrun";

/**
 * Progress submission per Work Item (UC-06 / UC-07 — SCRUM-51).
 * A new entry is always stored as `submitted` (Diajukan) and only counts toward
 * Approved Actual once it is reviewed and approved.
 */
export const progressEntryStatusValues = ["draft", "submitted", "approved", "returned"] as const;
export type ProgressEntryStatus = (typeof progressEntryStatusValues)[number];

export const PROGRESS_STATUS_META: Record<ProgressEntryStatus, { label: string; badgeClass: string }> = {
  draft: { label: "Draft", badgeClass: "border-slate-200 bg-slate-50 text-slate-700" },
  submitted: { label: "Diajukan", badgeClass: "border-blue-200 bg-blue-50 text-blue-700" },
  approved: { label: "Disetujui", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  returned: { label: "Dikembalikan", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
};

/** Project roles allowed to submit progress from the field. */
export const PROGRESS_SUBMIT_ROLES = ["supervisor", "project_control", "manager"] as const;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter.`)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null));

export const progressEntryInputSchema = z.object({
  workItemId: z.string().trim().min(1, "Pilih Work Item terlebih dahulu."),
  periodLabel: z
    .string()
    .trim()
    .min(2, "Label periode minimal 2 karakter (mis. W50-2026).")
    .max(40, "Label periode maksimal 40 karakter."),
  entryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal entri wajib diisi (YYYY-MM-DD)."),
  qtyThisPeriod: z.coerce
    .number()
    .finite("Qty periode ini harus berupa angka.")
    .gt(0, "Qty periode ini harus lebih besar dari 0."),
  evidenceUrl: z
    .string()
    .trim()
    .max(500, "Tautan evidence maksimal 500 karakter.")
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), "Tautan evidence harus berupa URL http(s) yang valid."),
  remarks: optionalText(500, "Catatan"),
  /** Required only when the submission pushes the cumulative past Contract Qty (SCRUM-52). */
  overrunClassification: z.enum(overrunClassificationValues).default("none"),
});

export type ProgressEntryInput = z.input<typeof progressEntryInputSchema>;
export type ParsedProgressEntryInput = z.output<typeof progressEntryInputSchema>;

export interface ProgressEntryRecord {
  id: string;
  workItemId: string;
  itemCode: string;
  workItemDescription: string;
  uom: string;
  contractQty: number;
  periodLabel: string;
  entryDate: string;
  qtyThisPeriod: number;
  evidenceUrl: string | null;
  remarks: string | null;
  status: ProgressEntryStatus;
  overrunClassification: OverrunClassification;
  submittedByName: string | null;
  reviewNotes: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

/** Calculation-rule bits the progress UI needs (subset of project configuration). */
export interface ProgressRuleView {
  weightBasis: "weight_factor" | "contract_qty";
  overrunPolicy: "warn_and_classify" | "block_overrun";
  progressApproverRole: "project_control" | "manager";
  requireEvidenceForProgress: boolean;
}

/** Review decision on a submitted entry (UC-08 — SCRUM-53). */
export const progressReviewDecisionValues = ["approved", "returned"] as const;
export type ProgressReviewDecision = (typeof progressReviewDecisionValues)[number];

export const progressReviewInputSchema = z
  .object({
    decision: z.enum(progressReviewDecisionValues),
    reviewNotes: optionalText(500, "Catatan review"),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "returned" && (value.reviewNotes ?? "").length < 3) {
      ctx.addIssue({
        code: "custom",
        path: ["reviewNotes"],
        message: "Catatan review wajib diisi minimal 3 karakter saat mengembalikan progress.",
      });
    }
  });

export type ProgressReviewInput = z.input<typeof progressReviewInputSchema>;
export type ParsedProgressReviewInput = z.output<typeof progressReviewInputSchema>;

export const PROGRESS_APPROVER_LABELS: Record<ProgressRuleView["progressApproverRole"], string> = {
  project_control: "Project Control",
  manager: "Project Manager",
};
