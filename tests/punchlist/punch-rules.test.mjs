import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const rules = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "punch-rules.ts")).href);
const schema = await import(pathToFileURL(path.join(repoRoot, "src", "features", "punchlist", "schema.ts")).href);
const { isIsoDate, isPunchOverdue, punchOverdueDays, todayInTimeZone } = rules;

test("today follows Asia/Jakarta, not UTC", () => {
  // 2026-12-13 18:30 UTC = 2026-12-14 01:30 WIB
  assert.equal(todayInTimeZone(new Date("2026-12-13T18:30:00Z")), "2026-12-14");
  assert.equal(todayInTimeZone(new Date("2026-12-13T16:59:00Z")), "2026-12-13");
});

test("iso date validation rejects impossible dates", () => {
  assert.equal(isIsoDate("2026-02-28"), true);
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(isIsoDate("13/12/2026"), false);
  assert.equal(isIsoDate(""), false);
});

test("open items past due date are overdue, closed ones never", () => {
  const today = "2026-12-13";
  assert.equal(isPunchOverdue({ dueDate: "2026-12-12", status: "open" }, today), true);
  assert.equal(punchOverdueDays({ dueDate: "2026-12-10", status: "rework" }, today), 3);
  assert.equal(isPunchOverdue({ dueDate: "2026-12-13", status: "open" }, today), false);
  assert.equal(isPunchOverdue({ dueDate: "2026-12-01", status: "closed" }, today), false);
});

const base = {
  punchCode: "PL-001",
  area: "Area 1",
  referenceCode: "T-2151",
  category: "cat_a",
  priority: "high",
  description: "Cladding sobek di elbow",
  picName: "Tim Insulasi A",
  dueDate: "2026-12-20",
  correctiveAction: "",
  status: "open",
};

test("category, priority, PIC and a valid due date are mandatory", () => {
  assert.equal(schema.punchInputSchema.safeParse(base).success, true);
  for (const [field, value] of [["category", ""], ["priority", undefined], ["picName", " "], ["dueDate", ""], ["dueDate", "2026-02-30"]]) {
    const res = schema.punchInputSchema.safeParse({ ...base, [field]: value });
    assert.equal(res.success, false, `${field}=${value} should fail`);
  }
});

test("only the assigned supervisor (or PM) can submit rework, from an open-ish status", () => {
  const { canSubmitRework } = rules;
  const item = { status: "rework", assigneeUserId: "sup-1" };
  assert.deepEqual(canSubmitRework(item, { userId: "sup-1", role: "supervisor" }), { ok: true });
  assert.equal(canSubmitRework(item, { userId: "sup-2", role: "supervisor" }).ok, false);
  assert.match(canSubmitRework(item, { userId: "sup-2", role: "supervisor" }).reason, /tidak ditugaskan/);
  assert.equal(canSubmitRework({ status: "open", assigneeUserId: null }, { userId: "sup-1", role: "supervisor" }).ok, false);
  assert.equal(canSubmitRework(item, { userId: "pm", role: "manager" }).ok, true);
  assert.equal(canSubmitRework(item, { userId: "ins", role: "inspector" }).ok, false);
  assert.equal(canSubmitRework({ status: "ready_for_inspection", assigneeUserId: "sup-1" }, { userId: "sup-1", role: "supervisor" }).ok, false);
  assert.equal(canSubmitRework({ status: "closed", assigneeUserId: "sup-1" }, { userId: "sup-1", role: "supervisor" }).ok, false);
});

test("rework notes are required", () => {
  assert.equal(schema.punchReworkSchema.safeParse({ reworkNotes: "ok" }).success, false);
  assert.equal(schema.punchReworkSchema.safeParse({ reworkNotes: "Cladding diganti baru" }).success, true);
});

test("inspector closes or returns only items ready for verification", () => {
  const { canVerifyPunch, isManualStatusChangeAllowed } = rules;
  const ready = { status: "ready_for_inspection" };
  assert.deepEqual(canVerifyPunch(ready, { role: "inspector" }, "close", ""), { ok: true });
  assert.equal(canVerifyPunch(ready, { role: "inspector" }, "return", "no").ok, false);
  assert.equal(canVerifyPunch(ready, { role: "inspector" }, "return", "Sealant belum rapat").ok, true);
  assert.equal(canVerifyPunch(ready, { role: "supervisor" }, "close", "").ok, false);
  assert.equal(canVerifyPunch({ status: "rework" }, { role: "inspector" }, "close", "").ok, false);
  assert.equal(canVerifyPunch({ status: "closed" }, { role: "inspector" }, "close", "").ok, false);
  assert.equal(canVerifyPunch({ status: "re_inspection" }, { role: "manager" }, "close", "").ok, true);
  assert.equal(isManualStatusChangeAllowed("open", "closed").ok, false);
  assert.equal(isManualStatusChangeAllowed("closed", "closed").ok, true);
  assert.equal(isManualStatusChangeAllowed("closed", "rework").ok, true);
});

test("verification outcome is validated", () => {
  assert.equal(schema.punchVerificationSchema.safeParse({ outcome: "close" }).success, true);
  assert.equal(schema.punchVerificationSchema.safeParse({ outcome: "approve", notes: "" }).success, false);
});
