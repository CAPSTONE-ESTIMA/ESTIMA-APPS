import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { searchDashboard, summarizeKpis } = await import(
  pathToFileURL(path.join(repoRoot, "src", "lib", "dashboard-kpi.ts")).href
);

const kpi = (overrides) => ({
  projectId: "p", code: "P", name: "P", status: "active", workItemCount: 2, approvedPercent: 40, plannedPercent: 50,
  pendingPercent: 10, pendingEntries: 1, manhours: 100.5, activePersonnel: 3, pendingInspections: 2, openPunch: 4,
  catAOpen: 1, overduePunch: 0, ...overrides,
});

test("a single project keeps its own numbers and pending never leaks into approved", () => {
  const t = summarizeKpis([kpi()]);
  assert.equal(t.approvedPercent, 40);
  assert.equal(t.pendingPercent, 10);
  assert.equal(t.variancePercent, -10);
});

test("portfolio averages only measured projects and sums the counts", () => {
  const t = summarizeKpis([
    kpi(),
    kpi({ approvedPercent: 61, plannedPercent: 60, pendingPercent: 0, manhours: 50 }),
    kpi({ workItemCount: 0, approvedPercent: null, plannedPercent: null, pendingPercent: null }),
  ]);
  assert.equal(t.approvedPercent, 50.5);
  assert.equal(t.plannedPercent, 55);
  assert.equal(t.variancePercent, -4.5);
  assert.equal(t.measuredProjects, 2);
  assert.equal(t.manhours, 251);
});

test("no measurable project shows no percentage instead of zero", () => {
  assert.equal(summarizeKpis([]).approvedPercent, null);
  assert.equal(summarizeKpis([]).variancePercent, null);
});

test("search matches modules and records on every word", () => {
  const modules = [{ slug: "scaffolding", title: "Scaffolding", metric: "2 unit", detail: "1 Green", href: "/scaffolding" }];
  const records = Array.from({ length: 15 }, (_, i) => ({ id: `${i}`, moduleTitle: "Scaffolding", code: `SCF-0${i}`, label: "Unit 100", href: "/scaffolding" }));
  assert.equal(searchDashboard("  ", modules, records).modules.length, 1);
  assert.equal(searchDashboard("GREEN", modules, records).modules.length, 1);
  const hit = searchDashboard("unit scf-0", modules, records);
  assert.equal(hit.records.length, 12);
  assert.equal(hit.totalRecords, 15);
  assert.equal(searchDashboard("tidak ada", modules, records).totalRecords, 0);
});
