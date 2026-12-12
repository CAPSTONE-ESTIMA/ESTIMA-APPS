import test from "node:test";
import assert from "node:assert/strict";
import {
  coreModuleKeys,
  formatCostBasisRate,
  getDefaultProjectConfig,
  normalizeProjectConfig,
  projectConfigSchema,
} from "../../src/features/project/schema.ts";
import { computeAuditDiff, flattenAuditSnapshot } from "../../src/lib/audit-diff.ts";

test("default configuration covers 3 groups and exactly 9 core modules", () => {
  const config = getDefaultProjectConfig();
  assert.equal(coreModuleKeys.length, 9);
  assert.deepEqual(Object.keys(config.enabledModules).sort(), [...coreModuleKeys].sort());
  assert.equal(config.defaultUnit, "m2");
  assert.equal(config.scaffoldInspectionCycleDays, 7);
  assert.deepEqual(config.calculationRule, {
    weightBasis: "weight_factor",
    overrunPolicy: "warn_and_classify",
    progressApproverRole: "project_control",
    requireEvidenceForProgress: true,
    insulationSurface: {
      fittingFactorSmall: 1.5,
      fittingFactorLarge: 1.35,
      fittingThresholdInch: 6,
      valveFactor: 2,
    },
  });
  assert.deepEqual(config.costBasis, { manpowerHourlyRate: null, materialDefaultUnitRate: null });
});

test("schema rejects invalid calculation rule and negative rates", () => {
  const base = getDefaultProjectConfig();
  assert.equal(
    projectConfigSchema.safeParse({
      ...base,
      calculationRule: { ...base.calculationRule, overrunPolicy: "ignore" },
    }).success,
    false
  );
  assert.equal(
    projectConfigSchema.safeParse({
      ...base,
      costBasis: { manpowerHourlyRate: -1, materialDefaultUnitRate: null },
    }).success,
    false
  );
});

test("normalizeProjectConfig keeps valid legacy fields and repairs invalid ones per field", () => {
  const config = normalizeProjectConfig({
    template: "insulation_only",
    defaultUnit: "m3",
    scaffoldInspectionCycleDays: 999,
    enabledModules: { scaffolding: false, hse: false, dailyReports: true },
    calculationRule: { weightBasis: "contract_qty", overrunPolicy: "nope" },
    costBasis: { manpowerHourlyRate: 60000, materialDefaultUnitRate: "abc" },
  });

  assert.equal(config.template, "insulation_only");
  assert.equal(config.defaultUnit, "m3");
  assert.equal(config.scaffoldInspectionCycleDays, 7);
  assert.equal(config.enabledModules.scaffolding, false);
  assert.equal(config.enabledModules.wbs, true);
  assert.equal("hse" in config.enabledModules, false);
  assert.equal(config.calculationRule.weightBasis, "contract_qty");
  assert.equal(config.calculationRule.overrunPolicy, "warn_and_classify");
  assert.equal(config.costBasis.manpowerHourlyRate, 60000);
  assert.equal(config.costBasis.materialDefaultUnitRate, null);
});

test("null rates render as 'Belum tersedia', never as zero", () => {
  assert.equal(formatCostBasisRate(null), "Belum tersedia");
  assert.match(formatCostBasisRate(0), /0/);
  assert.match(formatCostBasisRate(60000), /60\.000/);
});

test("configuration audit diff is reported per nested field", () => {
  const before = getDefaultProjectConfig();
  const after = {
    ...before,
    calculationRule: { ...before.calculationRule, overrunPolicy: "block_overrun" },
    costBasis: { ...before.costBasis, manpowerHourlyRate: 75000 },
  };
  const diff = computeAuditDiff(flattenAuditSnapshot(before), flattenAuditSnapshot(after));
  assert.deepEqual(diff.changedFields, [
    "calculationRule.overrunPolicy",
    "costBasis.manpowerHourlyRate",
  ]);
});
