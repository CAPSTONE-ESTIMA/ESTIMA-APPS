/**
 * Insulation surface area (SCRUM-85), following the client Quantity Progress Sheet
 * "M-1 Progress insulation.xlsx" (sheet W-1 kolom G–T):
 *
 *   Pipe     : ROUND(PI() * (OD + 2*thk) / 1000, 2)              M² per meter lari
 *   Fittings : ROUND(PI() * (OD + 2*thk) / 1000 * 1.5, 2) untuk ≤ 6", × 1.35 untuk > 6"
 *   Valves   : ROUND(PI() * (OD + 2*thk) / 1000 * 2, 2)          M² per EA
 *   Equipment: faktor 1 (qty sudah dalam M²)
 *
 * The fitting/valve multipliers come from the project calculation rule (SCRUM-44), not
 * from constants here. Pure module (no imports) so it can be unit-tested with node --test.
 */

export const equipmentCategoryValues = [
  "storage_tank",
  "vessel",
  "filter",
  "pumps",
  "reactor",
  "process_package",
  "blower",
  "kettles",
  "piping",
  "fittings",
  "valves",
  "tubing",
  "accessories",
  "other",
] as const;
export type EquipmentCategory = (typeof equipmentCategoryValues)[number];

/** Categories measured by pipe size (pipe size, OD and thickness are required). */
export const PIPE_CATEGORIES: readonly EquipmentCategory[] = ["piping", "fittings", "valves"];

export const EQUIPMENT_CATEGORY_META: Record<
  EquipmentCategory,
  { label: string; sheetLabel: string; itemLabel: string }
> = {
  storage_tank: { label: "Storage Tank", sheetLabel: "STORAGE TANK", itemLabel: "Storage Tank" },
  vessel: { label: "Vessel", sheetLabel: "VESSEL", itemLabel: "Vessel" },
  filter: { label: "Filter", sheetLabel: "FILTER", itemLabel: "Filter" },
  pumps: { label: "Pumps", sheetLabel: "PUMPS", itemLabel: "Pump" },
  reactor: { label: "Reactor", sheetLabel: "REACTOR", itemLabel: "Reactor" },
  process_package: { label: "Process Package", sheetLabel: "PROCESS PACKAGE", itemLabel: "Package" },
  blower: { label: "Blower", sheetLabel: "BLOWER", itemLabel: "Blower" },
  kettles: { label: "Kettles", sheetLabel: "KETTLES", itemLabel: "Kettle" },
  piping: { label: "Piping & Fitting (Pipe)", sheetLabel: "PIPING and FITTING", itemLabel: "Pipe" },
  fittings: {
    label: "Fittings (elbow, tee, flange, reducer)",
    sheetLabel: 'FITTINGS TYPE INSULATION ( ≤ 6"=1,5x and ≥ 6"=1.35x )',
    itemLabel: "Fittings (elbow, tee, flange & reducer)",
  },
  valves: {
    label: "Valves",
    sheetLabel: "VALVES TYPE INSULATION ( 2x piping square )",
    itemLabel: "Valves",
  },
  tubing: { label: "Tubing", sheetLabel: "TUBING", itemLabel: "Tubing" },
  accessories: { label: "Accessories", sheetLabel: "ACCESSORIES", itemLabel: "Accessories" },
  other: { label: "Lainnya", sheetLabel: "OTHERS", itemLabel: "Others" },
};

/**
 * Kelompok laporan (II.1 / II.2 / II.3 di template) diturunkan dari `insulationType`.
 * Urutan array = urutan tampil di register dan export.
 */
export const INSULATION_GROUP_ORDER = [
  "hot",
  "personnel_protection",
  "heat_tracing",
  "cold",
  "cryogenic",
  "acoustic",
] as const;
export type InsulationGroup = (typeof INSULATION_GROUP_ORDER)[number];

export const INSULATION_GROUP_META: Record<
  InsulationGroup,
  { sheetLabel: string; equipmentCode: string; pipeCode: string }
> = {
  hot: { sheetLabel: "HOT INSULATION", equipmentCode: "HC", pipeCode: "H" },
  personnel_protection: { sheetLabel: "PERSONNEL PROTECTION", equipmentCode: "PP", pipeCode: "PP" },
  heat_tracing: { sheetLabel: "HEAT OIL TRACING", equipmentCode: "HT", pipeCode: "HT" },
  cold: { sheetLabel: "COLD INSULATION", equipmentCode: "CC", pipeCode: "C" },
  cryogenic: { sheetLabel: "CRYOGENIC INSULATION", equipmentCode: "CR", pipeCode: "CR" },
  acoustic: { sheetLabel: "ACOUSTIC INSULATION", equipmentCode: "AC", pipeCode: "AC" },
};

export interface SurfaceRule {
  /** Multiplier for fittings up to and including the threshold size (template: 1.5). */
  fittingFactorSmall: number;
  /** Multiplier for fittings above the threshold size (template: 1.35). */
  fittingFactorLarge: number;
  /** Threshold in inch; sizes ≤ threshold use the small factor (template: 6"). */
  fittingThresholdInch: number;
  /** Valve multiplier on the equivalent pipe area (template header: "2x piping square"). */
  valveFactor: number;
}

export const DEFAULT_SURFACE_RULE: SurfaceRule = {
  fittingFactorSmall: 1.5,
  fittingFactorLarge: 1.35,
  fittingThresholdInch: 6,
  valveFactor: 2,
};

/**
 * Nominal pipe size (inch) → OD in mm as used by the client template (DN values,
 * e.g. 3/4" → 20 mm, 4" → 100 mm), used to pre-fill `pipeOdMm`.
 */
export const NOMINAL_PIPE_OD_MM: ReadonlyArray<readonly [number, number]> = [
  [0.5, 15],
  [0.75, 20],
  [1, 25],
  [1.25, 32],
  [1.5, 40],
  [2, 50],
  [2.5, 65],
  [3, 80],
  [4, 100],
  [5, 125],
  [6, 150],
  [8, 200],
  [10, 250],
  [12, 300],
  [14, 350],
  [16, 400],
  [18, 450],
  [20, 500],
  [24, 600],
];

export function isPipeCategory(category: string | null | undefined): boolean {
  return category === "piping" || category === "fittings" || category === "valves";
}

/**
 * Excel-compatible ROUND(x, digits) for display/report values: half away from zero, and
 * computed on the 15-significant-digit decimal so 0.245 rounds to 0.25 like Excel does.
 */
export function excelRound(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  return (Math.sign(value) * Math.round(scaled)) / factor;
}

/**
 * Parse a pipe size written like `3/4"`, `1 1/2"`, `1-1/2 in`, `2"`, `0.75` into inches.
 * Returns null when the text is not a size.
 */
export function parsePipeSizeInch(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const text = raw
    .toLowerCase()
    .replace(/[″"”]|inch(es)?|in\b/g, " ")
    .replace(",", ".")
    .trim();
  if (!text) return null;
  const mixed = text.match(/^(\d+)(?:\s+|-)(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : null;
  }
  const fraction = text.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const den = Number(fraction[2]);
    return den > 0 ? Number(fraction[1]) / den : null;
  }
  const plain = text.match(/^\d+(\.\d+)?$/);
  if (plain) {
    const value = Number(text);
    return value > 0 ? value : null;
  }
  return null;
}

/** Nominal OD (mm) for a pipe size text, or null if the size is not in the table. */
export function nominalOdForPipeSize(raw: string | null | undefined): number | null {
  const inch = parsePipeSizeInch(raw);
  if (inch === null) return null;
  const hit = NOMINAL_PIPE_OD_MM.find(([size]) => Math.abs(size - inch) < 1e-9);
  return hit ? hit[1] : null;
}

export interface SurfaceInput {
  equipmentCategory: string | null | undefined;
  pipeSizeInch: string | null | undefined;
  pipeOdMm: number | null | undefined;
  thicknessMm: number;
  quantity: number;
}

/** Multiplier applied on the plain pipe area for this row (1 for pipe and equipment). */
export function surfaceMultiplier(input: Pick<SurfaceInput, "equipmentCategory" | "pipeSizeInch">, rule: SurfaceRule): number {
  if (input.equipmentCategory === "fittings") {
    const inch = parsePipeSizeInch(input.pipeSizeInch);
    return inch !== null && inch > rule.fittingThresholdInch ? rule.fittingFactorLarge : rule.fittingFactorSmall;
  }
  if (input.equipmentCategory === "valves") return rule.valveFactor;
  return 1;
}

/**
 * Faktor luas per unit ("After Thickness – Unit"), rounded to 2 decimals.
 * Returns null for a pipe-category row whose OD/thickness is missing ("perlu dilengkapi").
 */
export function surfaceFactor(input: SurfaceInput, rule: SurfaceRule = DEFAULT_SURFACE_RULE): number | null {
  if (!isPipeCategory(input.equipmentCategory)) return 1;
  const od = input.pipeOdMm;
  if (od === null || od === undefined || !Number.isFinite(od) || od <= 0) return null;
  if (!Number.isFinite(input.thicknessMm) || input.thicknessMm <= 0) return null;
  const base = (Math.PI * (od + 2 * input.thicknessMm)) / 1000;
  return excelRound(base * surfaceMultiplier(input, rule), 2);
}

/** Total M² kontrak = quantity × faktor, rounded to 2 decimals; null when the factor is unknown. */
export function contractSurfaceM2(input: SurfaceInput, rule: SurfaceRule = DEFAULT_SURFACE_RULE): number | null {
  const factor = surfaceFactor(input, rule);
  if (factor === null || !Number.isFinite(input.quantity)) return null;
  return excelRound(input.quantity * factor, 2);
}

/** True when a row lacks the data needed to convert it to M² ("perlu dilengkapi"). */
export function needsSurfaceData(input: Omit<SurfaceInput, "quantity">): boolean {
  if (!input.equipmentCategory) return true;
  if (!isPipeCategory(input.equipmentCategory)) return false;
  return !input.pipeSizeInch?.trim() || surfaceFactor({ ...input, quantity: 0 }) === null;
}

export function insulationGroupOf(insulationType: string): InsulationGroup {
  return (INSULATION_GROUP_ORDER as readonly string[]).includes(insulationType)
    ? (insulationType as InsulationGroup)
    : "hot";
}

/** Short code shown in the DESCRIPTION column (HC/H/PP/…). */
export function insulationRowCode(insulationType: string, equipmentCategory: string | null | undefined): string {
  const meta = INSULATION_GROUP_META[insulationGroupOf(insulationType)];
  return isPipeCategory(equipmentCategory) ? meta.pipeCode : meta.equipmentCode;
}

export interface GroupedRow<T> {
  group: InsulationGroup;
  categories: { category: EquipmentCategory; rows: T[]; subtotalM2: number }[];
  subtotalM2: number;
}

/**
 * Group rows by kelompok (Hot / PP / Tracing / …) then sub-kategori, in template order,
 * with M² subtotals. Rows without a category go to "other". Empty groups are dropped.
 */
export function groupInsulationRows<
  T extends { insulationType: string; equipmentCategory: string | null | undefined },
>(rows: T[], m2Of: (row: T) => number | null): GroupedRow<T>[] {
  const result: GroupedRow<T>[] = [];
  for (const group of INSULATION_GROUP_ORDER) {
    const inGroup = rows.filter((r) => insulationGroupOf(r.insulationType) === group);
    if (inGroup.length === 0) continue;
    const categories: GroupedRow<T>["categories"] = [];
    for (const category of equipmentCategoryValues) {
      const inCat = inGroup.filter((r) => (r.equipmentCategory || "other") === category);
      if (inCat.length === 0) continue;
      const subtotalM2 = excelRound(inCat.reduce((sum, r) => sum + (m2Of(r) ?? 0), 0), 2);
      categories.push({ category, rows: inCat, subtotalM2 });
    }
    result.push({
      group,
      categories,
      subtotalM2: excelRound(categories.reduce((sum, c) => sum + c.subtotalM2, 0), 2),
    });
  }
  return result;
}
