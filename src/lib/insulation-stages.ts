/**
 * Insulation 8-stage tracker (PRD 4.6 — SCRUM-57).
 * Pure module (no imports) so it can be unit-tested with node --test.
 */

export const INSULATION_STAGES = [
  "not_started",
  "material_ready",
  "surface_ready",
  "insulation_installed",
  "cladding_installed",
  "qc_inspection",
  "punch_list",
  "completed",
] as const;

export type InsulationStage = (typeof INSULATION_STAGES)[number];

export interface StageSummary {
  total: number;
  counts: Record<InsulationStage, number>;
  /** Share of items per stage, 0–100, rounded to 1 decimal. */
  percents: Record<InsulationStage, number>;
}

export function summarizeInsulationStages(items: readonly { status: string }[]): StageSummary {
  const counts = Object.fromEntries(INSULATION_STAGES.map((s) => [s, 0])) as Record<InsulationStage, number>;
  let total = 0;
  for (const item of items) {
    if ((INSULATION_STAGES as readonly string[]).includes(item.status)) {
      counts[item.status as InsulationStage] += 1;
      total += 1;
    }
  }
  const percents = Object.fromEntries(
    INSULATION_STAGES.map((s) => [s, total > 0 ? Math.round((counts[s] / total) * 1000) / 10 : 0])
  ) as Record<InsulationStage, number>;
  return { total, counts, percents };
}

/** Position of a stage in the 8-step flow, 1-based (not_started = 1, completed = 8). */
export function stageStep(stage: InsulationStage): number {
  return INSULATION_STAGES.indexOf(stage) + 1;
}

/** "forward" / "backward" / "same" — a backward move (e.g. QC -> punch rework) is allowed but worth flagging. */
export function stageDirection(from: InsulationStage, to: InsulationStage): "forward" | "backward" | "same" {
  const diff = stageStep(to) - stageStep(from);
  return diff === 0 ? "same" : diff > 0 ? "forward" : "backward";
}
