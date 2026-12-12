import test from "node:test";
import assert from "node:assert/strict";
import {
  AUDIT_CSV_HEADERS,
  buildAuditCsv,
  buildAuditExportFilename,
  escapeCsvCell,
  matchesAuditSearch,
} from "../../src/lib/audit-csv.ts";

const sample = {
  createdAt: "2026-12-12T08:00:00.000Z",
  actorName: "Akhdan",
  actorEmail: "pm@estima.test",
  projectCode: "PRJ-01",
  projectId: "uuid-1",
  action: "project.configuration_updated",
  entityType: "project",
  entityId: "uuid-1",
  summary: 'Diubah: calculationRule.overrunPolicy (warn_and_classify → block_overrun), "notes"',
  metadata: { changes: { "calculationRule.overrunPolicy": { from: "a", to: "b" } } },
};

test("escapeCsvCell quotes values and neutralises formula injection", () => {
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell("=HYPERLINK(\"x\")"), '"\'=HYPERLINK(""x"")"');
  assert.equal(escapeCsvCell("-1+2"), "\"'-1+2\"");
  assert.equal(escapeCsvCell(null), '""');
});

test("buildAuditCsv emits BOM, header, CRLF rows, and changed fields", () => {
  const csv = buildAuditCsv([sample, { ...sample, actorName: null, projectCode: null, projectId: null }]);
  assert.ok(csv.startsWith("﻿"));
  const lines = csv.slice(1).trimEnd().split("\r\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[0], AUDIT_CSV_HEADERS.map((h) => `"${h}"`).join(","));
  assert.match(lines[1], /"calculationRule\.overrunPolicy"$/);
  assert.match(lines[2], /"System"/);
  assert.match(lines[2], /"Global"/);
});

test("matchesAuditSearch matches across actor, summary, and metadata case-insensitively", () => {
  assert.equal(matchesAuditSearch(sample, "AKHDAN"), true);
  assert.equal(matchesAuditSearch(sample, "block_overrun"), true);
  assert.equal(matchesAuditSearch(sample, "prj-01"), true);
  assert.equal(matchesAuditSearch(sample, "scaffold"), false);
  assert.equal(matchesAuditSearch(sample, "   "), true);
});

test("buildAuditExportFilename is filesystem safe", () => {
  const now = new Date("2026-12-12T10:00:00Z");
  assert.equal(buildAuditExportFilename("PRJ 01/A", now), "estima-audit-trail-prj-01-a-2026-12-12.csv");
  assert.equal(buildAuditExportFilename(null, now), "estima-audit-trail-global-2026-12-12.csv");
});
