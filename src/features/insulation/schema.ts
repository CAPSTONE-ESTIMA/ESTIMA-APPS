import { z } from "zod";
import { optionalWorkItemIdSchema } from "@/features/wbs/schema";
import {
  EQUIPMENT_CATEGORY_META,
  contractSurfaceM2,
  equipmentCategoryValues,
  isPipeCategory,
  parsePipeSizeInch,
  surfaceFactor,
  type EquipmentCategory,
  type SurfaceRule,
} from "@/lib/insulation-surface";

export { equipmentCategoryValues, type EquipmentCategory };

export const insulationTypeValues = [
  "hot",
  "cold",
  "cryogenic",
  "acoustic",
  "personnel_protection",
  "heat_tracing",
] as const;
export type InsulationType = (typeof insulationTypeValues)[number];

export const insulationUnitValues = ["m2", "m", "m3", "pcs", "lot"] as const;
export type InsulationUnit = (typeof insulationUnitValues)[number];

export const insulationStatusValues = [
  "not_started",
  "material_ready",
  "surface_ready",
  "insulation_installed",
  "cladding_installed",
  "qc_inspection",
  "punch_list",
  "completed",
] as const;
export type InsulationStatus = (typeof insulationStatusValues)[number];

export const INSULATION_TYPE_META: Record<
  InsulationType,
  { label: string; badgeClass: string }
> = {
  hot: {
    label: "Hot Thermal",
    badgeClass: "border-orange-200 bg-orange-50 text-orange-800",
  },
  cold: {
    label: "Cold Thermal",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
  cryogenic: {
    label: "Cryogenic",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  acoustic: {
    label: "Acoustic",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
  },
  personnel_protection: {
    label: "Personnel Protection (PP)",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  heat_tracing: {
    label: "Heat Oil Tracing",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

export const INSULATION_UNIT_LABELS: Record<InsulationUnit, string> = {
  m2: "m²",
  m: "m",
  m3: "m³",
  pcs: "pcs",
  lot: "lot",
};

export const INSULATION_STATUS_META: Record<
  InsulationStatus,
  { label: string; badgeClass: string; defaultProgress: number }
> = {
  not_started: {
    label: "Not Started",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
    defaultProgress: 0,
  },
  material_ready: {
    label: "Material Ready",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    defaultProgress: 15,
  },
  surface_ready: {
    label: "Surface Ready",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
    defaultProgress: 30,
  },
  insulation_installed: {
    label: "Insulation Installed",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
    defaultProgress: 60,
  },
  cladding_installed: {
    label: "Cladding Installed",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
    defaultProgress: 80,
  },
  qc_inspection: {
    label: "QC Inspection",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    defaultProgress: 90,
  },
  punch_list: {
    label: "Punch List",
    badgeClass: "border-red-200 bg-red-50 text-red-700",
    defaultProgress: 95,
  },
  completed: {
    label: "Completed",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    defaultProgress: 100,
  },
};

const optionalPositiveNumber = (label: string, max: number) =>
  z
    .number({ error: `${label} harus berupa angka.` })
    .positive(`${label} harus lebih besar dari 0.`)
    .max(max, `${label} maksimal ${max.toLocaleString("id-ID")}.`)
    .nullable()
    .optional();

export const insulationInputSchema = z
  .object({
    workCode: z
      .string()
      .trim()
      .min(2, "Kode work item minimal 2 karakter.")
      .max(40, "Kode work item maksimal 40 karakter.")
      .regex(/^[A-Za-z0-9_-]+$/, "Gunakan huruf, angka, tanda hubung (-), atau garis bawah (_)."),
    area: z.string().trim().min(2, "Area wajib diisi.").max(120),
    workPackage: z.string().trim().min(2, "Work package wajib diisi.").max(80),
    equipmentOrLine: z.string().trim().min(2, "Equipment / Line Number wajib diisi.").max(160),
    insulationType: z.enum(insulationTypeValues),
    material: z.string().trim().min(2, "Material insulasi wajib diisi.").max(120),
    thicknessMm: z
      .number({ error: "Ketebalan wajib diisi dalam mm." })
      .int("Ketebalan harus bilangan bulat (mm).")
      .positive("Ketebalan harus lebih besar dari 0 mm.")
      .max(1000, "Ketebalan maksimal 1000 mm."),
    claddingType: z.string().trim().min(2, "Tipe cladding/jacketing wajib diisi.").max(120),
    dimension: z.string().trim().max(120).optional().or(z.literal("")),
    /** Sub-kategori template client (SCRUM-85). Kosong = data lama "perlu dilengkapi". */
    equipmentCategory: z.enum(equipmentCategoryValues).optional().or(z.literal("")),
    pipeSizeInch: z.string().trim().max(20, "Ukuran pipa maksimal 20 karakter.").optional().or(z.literal("")),
    pipeOdMm: optionalPositiveNumber("OD pipa", 5000),
    itemCount: z
      .number({ error: "Jumlah item harus berupa angka." })
      .int("Jumlah item harus bilangan bulat.")
      .min(0, "Jumlah item tidak boleh negatif.")
      .max(100_000, "Jumlah item maksimal 100.000.")
      .nullable()
      .optional(),
    /** Harga satuan kontrak per M² (SCRUM-86). Kosong = belum ada harga. */
    unitRate: z
      .number({ error: "Harga satuan harus berupa angka." })
      .min(0, "Harga satuan tidak boleh negatif.")
      .max(1_000_000_000, "Harga satuan terlalu besar.")
      .nullable()
      .optional(),
    quantity: z
      .number({ error: "Quantity wajib diisi." })
      .positive("Quantity harus lebih besar dari 0.")
      .max(1_000_000, "Quantity maksimal 1.000.000."),
    unit: z.enum(insulationUnitValues),
    status: z.enum(insulationStatusValues),
    progressPercent: z.number().int().min(0).max(100),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    /** Optional link to a contract Work Item (SCRUM-58). */
    workItemId: optionalWorkItemIdSchema,
  })
  .superRefine((data, ctx) => {
    // Pipe fields are required only for piping / fittings / valves (SCRUM-85).
    if (!isPipeCategory(data.equipmentCategory)) return;
    if (!data.pipeSizeInch?.trim()) {
      ctx.addIssue({ code: "custom", path: ["pipeSizeInch"], message: 'Ukuran pipa (inch) wajib untuk kategori pipa, mis. 3/4".' });
    } else if (parsePipeSizeInch(data.pipeSizeInch) === null) {
      ctx.addIssue({ code: "custom", path: ["pipeSizeInch"], message: 'Format ukuran pipa tidak dikenali, contoh: 1/2", 1 1/2", 4".' });
    }
    if (data.pipeOdMm === null || data.pipeOdMm === undefined || Number.isNaN(data.pipeOdMm)) {
      ctx.addIssue({ code: "custom", path: ["pipeOdMm"], message: "OD pipa (mm) wajib untuk kategori pipa." });
    }
    if (data.equipmentCategory === "valves" && data.unit !== "pcs") {
      ctx.addIssue({ code: "custom", path: ["unit"], message: "Valve dihitung per EA — gunakan unit pcs." });
    }
    if ((data.equipmentCategory === "piping" || data.equipmentCategory === "fittings") && data.unit !== "m") {
      ctx.addIssue({ code: "custom", path: ["unit"], message: "Pipa & fitting dihitung per meter lari — gunakan unit m." });
    }
  });

export type InsulationInput = z.infer<typeof insulationInputSchema>;

/**
 * One-line technical spec used in audit summaries and previews (SCRUM-56), e.g.
 * "Hot Thermal · Rockwool 50 mm · cladding Aluminium 0.7 mm · 120 m²".
 */
export function describeInsulationSpec(item: {
  insulationType: InsulationType;
  material: string;
  thicknessMm: number;
  claddingType: string;
  quantity: number;
  unit: InsulationUnit;
}) {
  return [
    INSULATION_TYPE_META[item.insulationType].label,
    `${item.material} ${item.thicknessMm} mm`,
    `cladding ${item.claddingType}`,
    `${item.quantity} ${INSULATION_UNIT_LABELS[item.unit]}`,
  ].join(" · ");
}

/**
 * Audit / preview text for the surface conversion (SCRUM-85), e.g.
 * 'Pipe 3/4" OD 20 mm · faktor 0.25 m²/m · total 25 m²' or 'kategori belum diisi (perlu dilengkapi)'.
 */
export function describeInsulationSurface(
  item: {
    equipmentCategory: string | null;
    pipeSizeInch: string | null;
    pipeOdMm: number | null;
    thicknessMm: number;
    quantity: number;
    unit: InsulationUnit;
  },
  rule: SurfaceRule
) {
  if (!item.equipmentCategory) return "kategori belum diisi (perlu dilengkapi)";
  const label = EQUIPMENT_CATEGORY_META[item.equipmentCategory as EquipmentCategory]?.label ?? item.equipmentCategory;
  const factor = surfaceFactor(item, rule);
  const total = contractSurfaceM2(item, rule);
  const pipe = isPipeCategory(item.equipmentCategory)
    ? ` ${item.pipeSizeInch ?? "?"} OD ${item.pipeOdMm ?? "?"} mm`
    : "";
  if (factor === null || total === null) return `${label}${pipe} · faktor luas belum bisa dihitung (perlu dilengkapi)`;
  return `${label}${pipe} · faktor ${factor} m²/${INSULATION_UNIT_LABELS[item.unit]} · total ${total} m²`;
}

export interface InsulationWorkItem {
  id: string;
  projectId: string;
  workCode: string;
  area: string;
  workPackage: string;
  equipmentOrLine: string;
  insulationType: InsulationType;
  material: string;
  thicknessMm: number;
  claddingType: string;
  dimension: string | null;
  equipmentCategory: EquipmentCategory | null;
  pipeSizeInch: string | null;
  pipeOdMm: number | null;
  itemCount: number | null;
  unitRate: number | null;
  quantity: number;
  unit: InsulationUnit;
  status: InsulationStatus;
  progressPercent: number;
  notes: string | null;
  workItemId: string | null;
  createdAt: string;
  updatedAt: string;
}
