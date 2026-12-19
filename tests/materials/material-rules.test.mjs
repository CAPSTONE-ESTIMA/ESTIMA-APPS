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
