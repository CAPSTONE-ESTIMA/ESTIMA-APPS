import { z } from "zod";
import type { ScaffoldTagStatus } from "@/features/scaffolding/schema";

export const wbsNodeTypeValues = ["area", "work_package", "discipline"] as const;
export type WbsNodeType = (typeof wbsNodeTypeValues)[number];

export const wbsDisciplineValues = ["scaffolding", "insulation", "general"] as const;
export type WbsDiscipline = (typeof wbsDisciplineValues)[number];

export const WBS_NODE_TYPE_META: Record<
  WbsNodeType,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  area: {
    label: "Area / Unit",
    shortLabel: "Area",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  work_package: {
    label: "Work Package",
    shortLabel: "Work Package",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
  },
  discipline: {
    label: "Discipline",
    shortLabel: "Discipline",
    badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
  },
};

export const WBS_DISCIPLINE_LABELS: Record<WbsDiscipline, string> = {
  scaffolding: "Scaffolding",
  insulation: "Insulation",
  general: "General / Multi-Discipline",
};

export const wbsNodeInputSchema = z.object({
  parentId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  code: z
    .string()
    .trim()
    .min(2, "Kode WBS minimal 2 karakter.")
    .max(40, "Kode WBS maksimal 40 karakter.")
    .transform((v) => v.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(2, "Nama node WBS minimal 2 karakter.")
    .max(160, "Nama node WBS maksimal 160 karakter."),
  nodeType: z.enum(wbsNodeTypeValues),
  discipline: z.enum(wbsDisciplineValues),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export type WbsNodeInput = z.input<typeof wbsNodeInputSchema>;
export type ParsedWbsNodeInput = z.output<typeof wbsNodeInputSchema>;

export interface WbsNodeRecord {
  id: string;
  projectId: string;
  parentId: string | null;
  code: string;
  name: string;
  nodeType: WbsNodeType;
  discipline: WbsDiscipline;
  sortOrder: number;
  childCount: number;
  workItemCount: number;
  createdAt: string;
  updatedAt: string;
}

export const workItemStatusValues = ["active", "completed", "on_hold"] as const;
export type WorkItemStatus = (typeof workItemStatusValues)[number];

export const WORK_ITEM_STATUS_META: Record<
  WorkItemStatus,
  { label: string; badgeClass: string }
> = {
  active: {
    label: "Active",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  completed: {
    label: "Completed",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
  },
  on_hold: {
    label: "On Hold",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

export const workItemUomValues = ["m2", "m3", "m", "unit", "lot", "set"] as const;

export const workItemInputSchema = z.object({
  wbsNodeId: z.string().trim().min(1, "Pilih node WBS induk terlebih dahulu."),
  itemCode: z
    .string()
    .trim()
    .min(2, "Item Code minimal 2 karakter.")
    .max(50, "Item Code maksimal 50 karakter.")
    .transform((v) => v.toUpperCase()),
  equipmentOrTag: z
    .string()
    .trim()
    .max(120, "Equipment / Tag maksimal 120 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  description: z
    .string()
    .trim()
    .min(3, "Deskripsi pekerjaan minimal 3 karakter.")
    .max(240, "Deskripsi maksimal 240 karakter."),
  discipline: z.enum(wbsDisciplineValues),
  uom: z.string().trim().min(1, "UOM wajib diisi.").max(20),
  contractQty: z.coerce
    .number()
    .finite("Contract Qty harus berupa angka.")
    .gt(0, "Contract Qty harus lebih besar dari 0."),
  weightFactor: z.coerce
    .number()
    .finite("Weight Factor harus berupa angka.")
    .gt(0, "Weight Factor harus lebih besar dari 0."),
  plannedQtyToDate: z.coerce
    .number()
    .finite("Planned Qty to Date harus berupa angka.")
    .min(0, "Planned Qty to Date tidak boleh negatif.")
    .default(0),
  status: z.enum(workItemStatusValues).default("active"),
});

export type WorkItemInput = z.input<typeof workItemInputSchema>;
export type ParsedWorkItemInput = z.output<typeof workItemInputSchema>;

export interface WorkItemRecord {
  id: string;
  projectId: string;
  wbsNodeId: string;
  wbsCode: string;
  wbsName: string;
  itemCode: string;
  equipmentOrTag: string | null;
  description: string;
  discipline: WbsDiscipline;
  uom: string;
  contractQty: number;
  weightFactor: number;
  plannedQtyToDate: number;
  status: WorkItemStatus;
  createdAt: string;
  updatedAt: string;
}

/** Minimal Work Item info for "link to Work Item" selects in field modules (SCRUM-58). */
export interface WorkItemOption {
  id: string;
  itemCode: string;
  description: string;
  discipline: WbsDiscipline;
  uom: string;
}

/** A scaffold unit or insulation item linked to a Work Item, shown on the WBS page (SCRUM-58). */
export interface LinkedFieldRecord {
  id: string;
  workItemId: string;
  kind: "scaffold" | "insulation";
  code: string;
  label: string;
  status: string;
  /** ScaffTag saat ini; `null` untuk item insulasi. */
  tagStatus: ScaffoldTagStatus | null;
  progressPercent: number | null;
}

/** Optional Work Item id as submitted by a form: "" means "not linked". */
export const optionalWorkItemIdSchema = z.string().trim().max(64).optional().or(z.literal(""));
