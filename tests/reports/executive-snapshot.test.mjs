import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const { snapshotHealth, snapshotToRows } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "executive-snapshot.ts")).href
);

function baseSnapshot(overrides = {}) {
  return {
    generatedOn: "2026-12-19",
    project: { code: "PRJ-01", name: "Shutdown Unit 200", client: "Client A", location: "Cilegon" },
    progress: {
      workItemCount: 12,
      approvedActualPercent: 45.5,
      plannedPercent: 50,
      pendingPercent: 3.2,
      variancePercent: -4.5,
      overrunItemCount: 1,
      scheduleActualPercent: 40,
      scheduleBaselinePercent: 48,
    },
    quality: {
      rfiEvaluated: 10,
      rfiPassed: 8,
      passRate: 80,
      clientApprovalRate: 70,
      openNcr: 1,
      openPunch: 4,
      catAOpen: 0,
      overduePunch: 0,
    },
    resources: {
      activeManpower: 25,
      totalManpower: 30,
      manhours: 1200,
      manpowerCost: 60_000_000,
      materialCost: null,
      totalCost: null,
      lowStockItems: 0,
      openMaterialRequests: 2,
    },
    ...overrides,
  };
}

test("snapshot rows cover progress, quality and resources sections", () => {
  const rows = snapshotToRows(baseSnapshot());
  const sections = new Set(rows.map((r) => r[0]));
  assert.ok(sections.has("Progress"));
  assert.ok(sections.has("Kualitas"));
  assert.ok(sections.has("Sumber Daya"));
  assert.ok(rows.every((r) => r.length === 4));
});

test("missing cost rate is exported as 'Belum tersedia', not 0", () => {
  const rows = snapshotToRows(baseSnapshot());
  const material = rows.find((r) => r[1] === "Biaya Material (IDR)");
  const manpower = rows.find((r) => r[1] === "Biaya Manpower (IDR)");
  assert.equal(material[2], "Belum tersedia");
  assert.equal(manpower[2], "60000000");
});

test("health flags Cat A blockers, overdue punch, low stock and large negative variance", () => {
  assert.equal(snapshotHealth(baseSnapshot()).level, "ok");
  const bad = baseSnapshot({
    quality: { ...baseSnapshot().quality, catAOpen: 2, overduePunch: 1 },
    resources: { ...baseSnapshot().resources, lowStockItems: 3 },
    progress: { ...baseSnapshot().progress, variancePercent: -12 },
  });
  const health = snapshotHealth(bad);
  assert.equal(health.level, "attention");
  assert.equal(health.reasons.length, 4);
});
