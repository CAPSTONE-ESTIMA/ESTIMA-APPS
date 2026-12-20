import { z } from "zod";

export const materialCategoryValues = [
  "scaffolding",
  "insulation",
  "cladding",
  "consumables",
  "ppe_tools",
] as const;
export type MaterialCategory = (typeof materialCategoryValues)[number];

export const materialLifecycleValues = [
  "available",
  "reserved",
  "issued",
  "installed",
  "returned",
  "damaged_lost",
] as const;
export type MaterialLifecycle = (typeof materialLifecycleValues)[number];

export const MATERIAL_UNITS = ["m2", "m", "m3", "pcs", "roll", "sheet", "length", "box", "kg", "lot"] as const;

export const MATERIAL_CATEGORY_META: Record<
  MaterialCategory,
  { label: string; badgeClass: string }
> = {
  scaffolding: { label: "Scaffolding", badgeClass: "border-sky-200 bg-sky-50 text-sky-800" },
  insulation: { label: "Insulation", badgeClass: "border-orange-200 bg-orange-50 text-orange-800" },
  cladding: { label: "Cladding / Sheet", badgeClass: "border-violet-200 bg-violet-50 text-violet-800" },
  consumables: { label: "Consumables", badgeClass: "border-slate-200 bg-slate-100 text-slate-700" },
  ppe_tools: { label: "PPE & Tools", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800" },
};

export const MATERIAL_LIFECYCLE_META: Record<
  MaterialLifecycle,
  { label: string; badgeClass: string }
> = {
  available: { label: "Available", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  reserved: { label: "Reserved", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
  issued: { label: "Issued", badgeClass: "border-blue-200 bg-blue-50 text-blue-700" },
  installed: { label: "Installed / Erected", badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700" },
  returned: { label: "Returned", badgeClass: "border-slate-200 bg-slate-100 text-slate-700" },
  damaged_lost: { label: "Damaged / Lost", badgeClass: "border-red-200 bg-red-50 text-red-700" },
};

export const materialInputSchema = z.object({
  materialCode: z
    .string()
    .trim()
    .min(2, "Material code minimal 2 karakter.")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Gunakan huruf, angka, -, atau _."),
  name: z.string().trim().min(2, "Nama material wajib diisi.").max(200),
  category: z.enum(materialCategoryValues),
  warehouse: z.string().trim().min(2, "Lokasi warehouse / laydown wajib diisi.").max(120),
  unit: z.string().trim().min(1, "Satuan wajib diisi.").max(20),
  stockAvailable: z.number().min(0).max(10_000_000),
  stockReserved: z.number().min(0).max(10_000_000),
  stockIssued: z.number().min(0).max(10_000_000),
  minStock: z.number().min(0).max(10_000_000),
  lifecycleStatus: z.enum(materialLifecycleValues),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type MaterialInput = z.infer<typeof materialInputSchema>;

export interface MaterialItem {
  id: string;
  projectId: string;
  materialCode: string;
  name: string;
  category: MaterialCategory;
  warehouse: string;
  unit: string;
  stockAvailable: number;
  stockReserved: number;
  stockIssued: number;
  minStock: number;
  lifecycleStatus: MaterialLifecycle;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Canonical Low Stock rule (SCRUM-66):
 * Material is flagged Low Stock strictly when `stockAvailable < minStock`.
 */
export function isMaterialLowStock(item: {
  stockAvailable: number;
  minStock: number;
}): boolean {
  return item.stockAvailable < item.minStock;
}

/* ------------------------------------------------------------------ */
/* Permintaan & Mutasi Gudang — material_transactions (SCRUM-67/68)    */
/* ------------------------------------------------------------------ */

export const materialTransactionTypeValues = ["request", "issue", "return"] as const;
export type MaterialTransactionType = (typeof materialTransactionTypeValues)[number];

export const materialTransactionStatusValues = ["pending", "fulfilled", "cancelled", "posted"] as const;
export type MaterialTransactionStatus = (typeof materialTransactionStatusValues)[number];

export const MATERIAL_TX_TYPE_META: Record<MaterialTransactionType, { label: string; badgeClass: string }> = {
  request: { label: "Request", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
  issue: { label: "Issue", badgeClass: "border-blue-200 bg-blue-50 text-blue-700" },
  return: { label: "Return", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700" },
};

export const MATERIAL_TX_STATUS_META: Record<MaterialTransactionStatus, { label: string; badgeClass: string }> = {
  pending: { label: "Menunggu Warehouse", badgeClass: "border-amber-200 bg-amber-50 text-amber-800" },
  fulfilled: { label: "Terpenuhi", badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  cancelled: { label: "Dibatalkan", badgeClass: "border-slate-200 bg-slate-100 text-slate-600" },
  posted: { label: "Tercatat", badgeClass: "border-slate-200 bg-slate-50 text-slate-700" },
};

const txQtySchema = z
  .number({ error: "Qty harus berupa angka." })
  .positive("Qty harus lebih dari 0.")
  .max(10_000_000, "Qty terlalu besar.");

/** Supervisor mengajukan kebutuhan material lapangan (SCRUM-67). */
export const materialRequestInputSchema = z.object({
  materialId: z.string().trim().min(1, "Pilih material yang diminta."),
  workItemId: z.string().trim().min(1, "Pilih Work Item terkait."),
  qty: txQtySchema,
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().or(z.literal("")),
});
export type MaterialRequestInput = z.infer<typeof materialRequestInputSchema>;

export interface MaterialTransactionItem {
  id: string;
  projectId: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  unit: string;
  workItemId: string | null;
  workItemCode: string | null;
  workItemDescription: string | null;
  type: MaterialTransactionType;
  qty: number;
  status: MaterialTransactionStatus;
  requestId: string | null;
  notes: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Warehouse mencatat Issue / Return material (SCRUM-68). */
export const materialMovementInputSchema = z.object({
  type: z.enum(["issue", "return"]),
  materialId: z.string().trim().min(1, "Pilih material."),
  qty: txQtySchema,
  workItemId: z.string().trim().optional().or(z.literal("")),
  /** Issue yang memenuhi permintaan Supervisor. */
  requestId: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional().or(z.literal("")),
});
export type MaterialMovementInput = z.infer<typeof materialMovementInputSchema>;
