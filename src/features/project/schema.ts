import { z } from "zod";
import type { ProjectRole } from "@/features/administration/schema";

export const projectStatusValues = ["draft", "active", "completed", "archived"] as const;
export type ProjectStatus = (typeof projectStatusValues)[number];

export const projectTemplateValues = [
  "scaffolding_insulation",
  "scaffolding_only",
  "insulation_only",
  "shutdown_maintenance",
] as const;
export type ProjectTemplate = (typeof projectTemplateValues)[number];

export const PROJECT_TEMPLATE_LABELS: Record<ProjectTemplate, string> = {
  scaffolding_insulation: "Oil & Gas — Scaffolding + Insulation",
  scaffolding_only: "Industrial — Scaffolding Only",
  insulation_only: "Industrial — Thermal & Acoustic Insulation",
  shutdown_maintenance: "Plant Turnaround / Shutdown Maintenance",
};

/**
 * 9 modul inti yang dapat diaktifkan/nonaktifkan per proyek (PRD 4.2 kelompok 1).
 */
export const coreModuleKeys = [
  "wbs",
  "planning",
  "excelIntegration",
  "scaffolding",
  "insulation",
  "quality",
  "punchlist",
  "manpower",
  "materials",
] as const;
export type CoreModuleKey = (typeof coreModuleKeys)[number];

/** Slug modul (src/config/modules.ts) yang dimatikan di konfigurasi proyek. */
export function getDisabledModuleSlugs(config: ProjectConfiguration): string[] {
  return coreModuleKeys
    .filter((key) => !config.enabledModules[key])
    .map((key) => (key === "excelIntegration" ? "excel-integration" : key));
}

export const weightBasisValues = ["weight_factor", "contract_qty"] as const;
export const overrunPolicyValues = ["warn_and_classify", "block_overrun"] as const;
export const progressApproverRoleValues = ["project_control", "manager"] as const;

export type WeightBasis = (typeof weightBasisValues)[number];
export type OverrunPolicy = (typeof overrunPolicyValues)[number];
export type ProgressApproverRole = (typeof progressApproverRoleValues)[number];

const enabledModulesSchema = z.object(
  Object.fromEntries(coreModuleKeys.map((key) => [key, z.boolean().default(true)])) as Record<
    CoreModuleKey,
    z.ZodDefault<z.ZodBoolean>
  >
);

/**
 * Default faktor luas insulasi — sama dengan DEFAULT_SURFACE_RULE di src/lib/insulation-surface.ts
 * (ditulis ulang di sini agar modul ini tetap bisa di-load langsung oleh node --test).
 */
const DEFAULT_SURFACE_RULE = {
  fittingFactorSmall: 1.5,
  fittingFactorLarge: 1.35,
  fittingThresholdInch: 6,
  valveFactor: 2,
} as const;

const surfaceMultiplierSchema = z
  .number({ error: "Faktor harus berupa angka." })
  .min(0.1, "Faktor minimal 0,1.")
  .max(10, "Faktor maksimal 10.");

export const insulationSurfaceRuleSchema = z.object({
  fittingFactorSmall: surfaceMultiplierSchema.default(DEFAULT_SURFACE_RULE.fittingFactorSmall),
  fittingFactorLarge: surfaceMultiplierSchema.default(DEFAULT_SURFACE_RULE.fittingFactorLarge),
  fittingThresholdInch: z
    .number({ error: "Batas ukuran harus berupa angka." })
    .min(0.5, "Batas ukuran minimal 0,5 inch.")
    .max(60, "Batas ukuran maksimal 60 inch.")
    .default(DEFAULT_SURFACE_RULE.fittingThresholdInch),
  valveFactor: surfaceMultiplierSchema.default(DEFAULT_SURFACE_RULE.valveFactor),
});

/** Kelompok 2 — Calculation Rule Progress (terpisah dari Excel mapping profile). */
export const calculationRuleSchema = z.object({
  weightBasis: z.enum(weightBasisValues).default("weight_factor"),
  overrunPolicy: z.enum(overrunPolicyValues).default("warn_and_classify"),
  progressApproverRole: z.enum(progressApproverRoleValues).default("project_control"),
  requireEvidenceForProgress: z.boolean().default(true),
  /**
   * Faktor luas permukaan insulasi (SCRUM-85) — mengikuti template client, tapi dapat
   * diubah per proyek: fitting ≤ threshold × small, > threshold × large, valve × valveFactor.
   */
  insulationSurface: insulationSurfaceRuleSchema.default(() => insulationSurfaceRuleSchema.parse({})),
});

const nullableRate = z
  .number({ error: "Tarif harus berupa angka." })
  .min(0, "Tarif tidak boleh negatif.")
  .max(1_000_000_000_000, "Tarif terlalu besar.")
  .nullable()
  .default(null);

/**
 * Kelompok 3 — Basis tarif rekap biaya (opsional, IDR).
 * `null` berarti "Belum tersedia" dan tidak boleh diasumsikan nol.
 */
export const costBasisSchema = z.object({
  manpowerHourlyRate: nullableRate,
  materialDefaultUnitRate: nullableRate,
});

export const projectConfigSchema = z.object({
  template: z.enum(projectTemplateValues).default("scaffolding_insulation"),
  defaultUnit: z.enum(["m2", "m3", "m"]).default("m2"),
  scaffoldInspectionCycleDays: z
    .number()
    .int("Siklus inspeksi harus bilangan bulat.")
    .min(1, "Siklus inspeksi minimal 1 hari.")
    .max(30, "Siklus inspeksi maksimal 30 hari.")
    .default(7),
  enabledModules: enabledModulesSchema.default(
    () => Object.fromEntries(coreModuleKeys.map((key) => [key, true])) as Record<CoreModuleKey, boolean>
  ),
  calculationRule: calculationRuleSchema.default(() => calculationRuleSchema.parse({})),
  costBasis: costBasisSchema.default(() => costBasisSchema.parse({})),
  /** Nomor kontrak / PO untuk header laporan Excel (SCRUM-86). */
  contractNumber: z.string().trim().max(120, "Nomor kontrak maksimal 120 karakter.").default(""),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").default(""),
});

export type ProjectConfiguration = z.infer<typeof projectConfigSchema>;
export type CalculationRule = z.infer<typeof calculationRuleSchema>;
export type InsulationSurfaceRule = z.infer<typeof insulationSurfaceRuleSchema>;
export type CostBasis = z.infer<typeof costBasisSchema>;

export function getDefaultProjectConfig(): ProjectConfiguration {
  return projectConfigSchema.parse({});
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickValid<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

function normalizeSurfaceRule(raw: unknown): InsulationSurfaceRule {
  const source = asRecord(raw);
  const shape = insulationSurfaceRuleSchema.shape;
  return {
    fittingFactorSmall: pickValid(shape.fittingFactorSmall, source.fittingFactorSmall, DEFAULT_SURFACE_RULE.fittingFactorSmall),
    fittingFactorLarge: pickValid(shape.fittingFactorLarge, source.fittingFactorLarge, DEFAULT_SURFACE_RULE.fittingFactorLarge),
    fittingThresholdInch: pickValid(
      shape.fittingThresholdInch,
      source.fittingThresholdInch,
      DEFAULT_SURFACE_RULE.fittingThresholdInch
    ),
    valveFactor: pickValid(shape.valveFactor, source.valveFactor, DEFAULT_SURFACE_RULE.valveFactor),
  };
}

/**
 * Normalisasi konfigurasi tersimpan (JSONB) secara toleran per-field, sehingga satu
 * nilai legacy/korup tidak mereset seluruh konfigurasi ke default.
 */
export function normalizeProjectConfig(
  raw: Record<string, unknown> | null | undefined
): ProjectConfiguration {
  const defaults = getDefaultProjectConfig();
  const source = asRecord(raw);
  const shape = projectConfigSchema.shape;

  const rawModules = asRecord(source.enabledModules);
  const enabledModules = { ...defaults.enabledModules };
  for (const key of coreModuleKeys) {
    if (typeof rawModules[key] === "boolean") enabledModules[key] = rawModules[key];
  }

  const rawRule = asRecord(source.calculationRule);
  const ruleShape = calculationRuleSchema.shape;
  const calculationRule: CalculationRule = {
    weightBasis: pickValid(ruleShape.weightBasis, rawRule.weightBasis, defaults.calculationRule.weightBasis),
    overrunPolicy: pickValid(
      ruleShape.overrunPolicy,
      rawRule.overrunPolicy,
      defaults.calculationRule.overrunPolicy
    ),
    progressApproverRole: pickValid(
      ruleShape.progressApproverRole,
      rawRule.progressApproverRole,
      defaults.calculationRule.progressApproverRole
    ),
    requireEvidenceForProgress: pickValid(
      ruleShape.requireEvidenceForProgress,
      rawRule.requireEvidenceForProgress,
      defaults.calculationRule.requireEvidenceForProgress
    ),
    insulationSurface: normalizeSurfaceRule(rawRule.insulationSurface),
  };

  const rawCost = asRecord(source.costBasis);
  const costBasis: CostBasis = {
    manpowerHourlyRate: pickValid(nullableRate, rawCost.manpowerHourlyRate ?? null, null),
    materialDefaultUnitRate: pickValid(nullableRate, rawCost.materialDefaultUnitRate ?? null, null),
  };

  return {
    template: pickValid(shape.template, source.template, defaults.template),
    defaultUnit: pickValid(shape.defaultUnit, source.defaultUnit, defaults.defaultUnit),
    scaffoldInspectionCycleDays: pickValid(
      shape.scaffoldInspectionCycleDays,
      source.scaffoldInspectionCycleDays,
      defaults.scaffoldInspectionCycleDays
    ),
    enabledModules,
    calculationRule,
    costBasis,
    contractNumber: pickValid(shape.contractNumber, source.contractNumber, defaults.contractNumber),
    notes: pickValid(shape.notes, source.notes, defaults.notes),
  };
}

/**
 * Format tarif opsional: `null` ditampilkan sebagai "Belum tersedia" (bukan Rp 0).
 */
export function formatCostBasisRate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Belum tersedia";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export const projectInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Kode proyek minimal 2 karakter.")
      .max(40, "Kode proyek maksimal 40 karakter.")
      .regex(/^[A-Za-z0-9_-]+$/, "Kode hanya boleh huruf, angka, tanda hubung (-), atau garis bawah (_)."),
    name: z
      .string()
      .trim()
      .min(3, "Nama proyek minimal 3 karakter.")
      .max(200, "Nama proyek maksimal 200 karakter."),
    client: z
      .string()
      .trim()
      .min(2, "Nama klien minimal 2 karakter.")
      .max(200, "Nama klien maksimal 200 karakter."),
    location: z
      .string()
      .trim()
      .max(200, "Lokasi maksimal 200 karakter.")
      .optional()
      .or(z.literal("")),
    startDate: z.string().trim().max(20).optional().or(z.literal("")),
    endDate: z.string().trim().max(20).optional().or(z.literal("")),
    status: z.enum(projectStatusValues),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.endDate >= data.startDate;
      }
      return true;
    },
    {
      message: "Tanggal selesai (End Date) tidak boleh lebih awal dari Start Date.",
      path: ["endDate"],
    }
  );

export type ProjectInput = z.infer<typeof projectInputSchema>;

export interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  client: string;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  status: ProjectStatus;
  role: ProjectRole;
  createdAt: string;
  /** Slug modul yang dimatikan Project Manager di proyek ini. */
  disabledModules: string[];
}

export interface ProjectDetailMember {
  userId: string;
  userName: string;
  userEmail: string;
  role: ProjectRole;
}

export interface ProjectDetail extends ProjectSummary {
  configuration: ProjectConfiguration;
  members: ProjectDetailMember[];
}
