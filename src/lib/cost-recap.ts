/**
 * Rekapitulasi ringkas biaya sumber daya (UC-18 — SCRUM-69). Baca-saja, non-accounting.
 * - Biaya manpower = manhour (regular + overtime) × tarif manpower / jam.
 * - Biaya material = qty issued × valuasi material default / unit.
 * Tarif `null` berarti "Belum tersedia": biaya dibiarkan `null`, TIDAK diasumsikan nol.
 * Modul murni supaya bisa di-unit-test dengan node --test.
 */

export const COST_NOT_AVAILABLE_LABEL = "Belum tersedia";

export interface CostBasisInput {
  manpowerHourlyRate: number | null;
  materialDefaultUnitRate: number | null;
}

export interface ManpowerCostSource {
  trade: string;
  regularHoursTotal: number;
  overtimeHoursTotal: number;
}

export interface MaterialCostSource {
  materialCode: string;
  name: string;
  category: string;
  unit: string;
  stockIssued: number;
}

export interface ManpowerCostLine {
  trade: string;
  headcount: number;
  regularHours: number;
  overtimeHours: number;
  manhours: number;
  cost: number | null;
}

export interface MaterialCostLine {
  materialCode: string;
  name: string;
  category: string;
  unit: string;
  qtyIssued: number;
  cost: number | null;
}

export interface ResourceCostRecap {
  manpower: {
    hourlyRate: number | null;
    regularHours: number;
    overtimeHours: number;
    manhours: number;
    cost: number | null;
    lines: ManpowerCostLine[];
  };
  material: {
    unitRate: number | null;
    qtyIssued: number;
    cost: number | null;
    lines: MaterialCostLine[];
  };
  /** Total hanya dihitung bila kedua tarif tersedia. */
  totalCost: number | null;
  /** Jumlah komponen yang tarifnya sudah tersedia (untuk keterangan parsial). */
  availableCost: number;
  missingRates: ("manpower" | "material")[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isRate(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function costOf(qty: number, rate: number | null): number | null {
  return isRate(rate) ? round2(qty * rate) : null;
}

export function computeResourceCostRecap(input: {
  manpower: ManpowerCostSource[];
  materials: MaterialCostSource[];
  costBasis: CostBasisInput;
}): ResourceCostRecap {
  const hourlyRate = isRate(input.costBasis.manpowerHourlyRate) ? input.costBasis.manpowerHourlyRate : null;
  const unitRate = isRate(input.costBasis.materialDefaultUnitRate) ? input.costBasis.materialDefaultUnitRate : null;

  const byTrade = new Map<string, ManpowerCostLine>();
  for (const person of input.manpower) {
    const regular = Math.max(0, person.regularHoursTotal || 0);
    const overtime = Math.max(0, person.overtimeHoursTotal || 0);
    const line = byTrade.get(person.trade) ?? {
      trade: person.trade,
      headcount: 0,
      regularHours: 0,
      overtimeHours: 0,
      manhours: 0,
      cost: null,
    };
    line.headcount += 1;
    line.regularHours = round2(line.regularHours + regular);
    line.overtimeHours = round2(line.overtimeHours + overtime);
    line.manhours = round2(line.regularHours + line.overtimeHours);
    byTrade.set(person.trade, line);
  }
  const manpowerLines = [...byTrade.values()]
    .map((line) => ({ ...line, cost: costOf(line.manhours, hourlyRate) }))
    .sort((a, b) => b.manhours - a.manhours);

  const regularHours = round2(manpowerLines.reduce((s, l) => s + l.regularHours, 0));
  const overtimeHours = round2(manpowerLines.reduce((s, l) => s + l.overtimeHours, 0));
  const manhours = round2(regularHours + overtimeHours);

  const materialLines = input.materials
    .filter((m) => (m.stockIssued || 0) > 0)
    .map((m) => ({
      materialCode: m.materialCode,
      name: m.name,
      category: m.category,
      unit: m.unit,
      qtyIssued: round2(m.stockIssued),
      cost: costOf(m.stockIssued, unitRate),
    }))
    .sort((a, b) => b.qtyIssued - a.qtyIssued);
  const qtyIssued = round2(materialLines.reduce((s, l) => s + l.qtyIssued, 0));

  const manpowerCost = costOf(manhours, hourlyRate);
  const materialCost = unitRate === null ? null : round2(materialLines.reduce((s, l) => s + (l.cost ?? 0), 0));

  const missingRates: ResourceCostRecap["missingRates"] = [];
  if (hourlyRate === null) missingRates.push("manpower");
  if (unitRate === null) missingRates.push("material");

  return {
    manpower: { hourlyRate, regularHours, overtimeHours, manhours, cost: manpowerCost, lines: manpowerLines },
    material: { unitRate, qtyIssued, cost: materialCost, lines: materialLines },
    totalCost: manpowerCost !== null && materialCost !== null ? round2(manpowerCost + materialCost) : null,
    availableCost: round2((manpowerCost ?? 0) + (materialCost ?? 0)),
    missingRates,
  };
}

/** Format Rupiah; `null` → "Belum tersedia" (bukan Rp 0). */
export function formatIdr(value: number | null): string {
  if (value === null) return COST_NOT_AVAILABLE_LABEL;
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}
