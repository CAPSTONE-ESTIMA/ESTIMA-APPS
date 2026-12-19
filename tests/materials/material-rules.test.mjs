import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(__filename), "..", "..");
const rules = await import(pathToFileURL(path.join(repoRoot, "src", "lib", "material-rules.ts")).href);
const schema = await import(pathToFileURL(path.join(repoRoot, "src", "features", "materials", "schema.ts")).href);
const { canRequestMaterial, isOpenRequest } = rules;

test("only supervisor / PC / PM may request material", () => {
  assert.equal(canRequestMaterial("supervisor").ok, true);
  assert.equal(canRequestMaterial("project_control").ok, true);
  assert.equal(canRequestMaterial("manager").ok, true);
  assert.equal(canRequestMaterial("warehouse").ok, false);
  assert.equal(canRequestMaterial("management").ok, false);
  assert.equal(canRequestMaterial("inspector").ok, false);
});

test("request input requires material, work item and qty > 0", () => {
  const { materialRequestInputSchema } = schema;
  assert.equal(
    materialRequestInputSchema.safeParse({ materialId: "m1", workItemId: "w1", qty: 5 }).success,
    true
  );
  assert.equal(materialRequestInputSchema.safeParse({ materialId: "m1", workItemId: "", qty: 5 }).success, false);
  assert.equal(materialRequestInputSchema.safeParse({ materialId: "m1", workItemId: "w1", qty: 0 }).success, false);
  assert.equal(materialRequestInputSchema.safeParse({ materialId: "", workItemId: "w1", qty: 1 }).success, false);
});

test("only pending requests are open for the warehouse", () => {
  assert.equal(isOpenRequest({ type: "request", status: "pending" }), true);
  assert.equal(isOpenRequest({ type: "request", status: "fulfilled" }), false);
  assert.equal(isOpenRequest({ type: "request", status: "cancelled" }), false);
  assert.equal(isOpenRequest({ type: "issue", status: "posted" }), false);
});

test("only warehouse / PM may post issue & return", () => {
  const { canPostMaterialMovement } = rules;
  assert.equal(canPostMaterialMovement("warehouse").ok, true);
  assert.equal(canPostMaterialMovement("manager").ok, true);
  assert.equal(canPostMaterialMovement("supervisor").ok, false);
  assert.equal(canPostMaterialMovement("management").ok, false);
});

test("issue moves qty from available to issued and is rejected above available", () => {
  const { applyMovement, validateMovement } = rules;
  const balance = { stockAvailable: 100, stockIssued: 20 };
  assert.deepEqual(applyMovement(balance, "issue", 30), { stockAvailable: 70, stockIssued: 50 });
  assert.deepEqual(applyMovement(balance, "issue", 100), { stockAvailable: 0, stockIssued: 120 });

  const rejected = validateMovement(balance, "issue", 100.5, "m2");
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason, /melebihi saldo tersedia/);
  assert.throws(() => applyMovement(balance, "issue", 101), /Issue ditolak/);
});

test("return moves qty back to available and is rejected above active issued qty", () => {
  const { applyMovement, validateMovement } = rules;
  const balance = { stockAvailable: 10, stockIssued: 15 };
  assert.deepEqual(applyMovement(balance, "return", 15), { stockAvailable: 25, stockIssued: 0 });

  const rejected = validateMovement(balance, "return", 16);
  assert.equal(rejected.ok, false);
  assert.match(rejected.reason, /melebihi qty issued aktif/);
});

test("decimal quantities never leave a negative or drifting balance", () => {
  const { applyMovement } = rules;
  let balance = { stockAvailable: 0.3, stockIssued: 0 };
  balance = applyMovement(balance, "issue", 0.1);
  balance = applyMovement(balance, "issue", 0.2);
  assert.deepEqual(balance, { stockAvailable: 0, stockIssued: 0.3 });
  balance = applyMovement(balance, "return", 0.3);
  assert.deepEqual(balance, { stockAvailable: 0.3, stockIssued: 0 });
});

test("zero or negative qty is invalid for movements", () => {
  const { validateMovement } = rules;
  assert.equal(validateMovement({ stockAvailable: 5, stockIssued: 5 }, "issue", 0).ok, false);
  assert.equal(validateMovement({ stockAvailable: 5, stockIssued: 5 }, "return", -1).ok, false);
});

test("movement input schema accepts issue linked to a request", () => {
  const { materialMovementInputSchema } = schema;
  assert.equal(
    materialMovementInputSchema.safeParse({ type: "issue", materialId: "m1", qty: 2, requestId: "r1" }).success,
    true
  );
  assert.equal(materialMovementInputSchema.safeParse({ type: "request", materialId: "m1", qty: 2 }).success, false);
});
