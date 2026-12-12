import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAuditMetadata, pickEntityLabel } from "../../src/lib/audit-diff.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const repoDir = join(root, "src/server/repositories");
const repositories = readdirSync(repoDir).filter((f) => f.endsWith(".ts"));

test("domain repositories write audit only through writeAuditEvent(tx, ...)", () => {
  for (const file of repositories) {
    if (file === "audit.repository.ts") continue;
    const source = readFileSync(join(repoDir, file), "utf8");
    assert.doesNotMatch(source, /insert\(auditLogs\)/, `${file} bypasses writeAuditEvent`);
    if (/writeAuditEvent\(/.test(source)) {
      assert.doesNotMatch(
        source,
        /writeAuditEvent\(getDb\(\)/,
        `${file} must pass the active transaction, not getDb()`
      );
    }
  }
});

test("no code path can update or delete audit_logs", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) {
        const source = readFileSync(full, "utf8");
        if (/\.(update|delete)\(auditLogs\)/.test(source)) offenders.push(full);
      }
    }
  };
  walk(join(root, "src"));
  assert.deepEqual(offenders, []);
});

test("database migration enforces append-only audit_logs via trigger", () => {
  const journal = JSON.parse(readFileSync(join(root, "drizzle/meta/_journal.json"), "utf8"));
  const entry = journal.entries.find((e) => e.tag === "0009_audit_logs_append_only");
  assert.ok(entry, "migration 0009 must be registered in the drizzle journal");
  const sql = readFileSync(join(root, "drizzle/0009_audit_logs_append_only.sql"), "utf8");
  assert.match(sql, /BEFORE UPDATE OR DELETE ON "audit_logs"/);
  assert.match(sql, /BEFORE TRUNCATE ON "audit_logs"/);
});

test("pickEntityLabel resolves module-specific *Code identifiers", () => {
  assert.equal(pickEntityLabel({ id: "1", materialCode: "MAT-01", name: "Rockwool" }), "MAT-01");
  assert.equal(pickEntityLabel({ code: "PRJ-1", workCode: "W-1" }), "PRJ-1");
  assert.equal(pickEntityLabel({ title: "Doc" }), "Doc");
  assert.equal(pickEntityLabel({}), null);
});

test("create/delete events carry snapshot and readable summary", () => {
  const created = buildAuditMetadata({
    action: "material.created",
    entityType: "material",
    after: { id: "m1", materialCode: "MAT-01", createdAt: new Date("2026-12-12T00:00:00Z") },
  });
  assert.equal(created.summary, "Membuat material (MAT-01)");
  assert.equal(created.after?.createdAt, undefined);

  const deleted = buildAuditMetadata({
    action: "punch.deleted",
    entityType: "punch_item",
    before: { id: "p1", punchCode: "PL-07" },
  });
  assert.equal(deleted.summary, "Menghapus punch_item (PL-07)");
  assert.equal(deleted.before?.punchCode, "PL-07");
});
