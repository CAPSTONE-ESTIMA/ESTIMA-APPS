import test from "node:test";
import assert from "node:assert/strict";
import {
  clampInspectionCycle,
  inspectionCycleError,
  projectDurationDays,
} from "../../src/lib/inspection-cycle.ts";

test("durasi proyek dihitung inklusif dan null bila tanggal belum lengkap", () => {
  assert.equal(projectDurationDays("2026-12-01", "2026-12-07"), 7);
  assert.equal(projectDurationDays("2026-12-01", "2026-12-01"), 1);
  assert.equal(projectDurationDays("2026-12-01", null), null);
  assert.equal(projectDurationDays("", "2026-12-07"), null);
  assert.equal(projectDurationDays("2026-12-07", "2026-12-01"), null);
});

test("siklus sama dengan durasi diterima, satu hari lebih panjang ditolak", () => {
  assert.equal(inspectionCycleError(7, "2026-12-01", "2026-12-07"), null);
  assert.match(inspectionCycleError(8, "2026-12-01", "2026-12-07"), /8 hari.*7 hari/);
  assert.equal(inspectionCycleError(30, "2026-12-01", null), null);
});

test("siklus bawaan proyek baru mengikuti durasi proyek yang lebih pendek", () => {
  assert.equal(clampInspectionCycle(7, "2026-12-01", "2026-12-03"), 3);
  assert.equal(clampInspectionCycle(7, "2026-12-01", "2026-12-31"), 7);
  assert.equal(clampInspectionCycle(7, null, null), 7);
});
