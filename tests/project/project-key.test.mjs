import test from "node:test";
import assert from "node:assert/strict";
import { parseProjectKey, projectDetailHref } from "../../src/features/project/project-key.ts";

test("parseProjectKey recognises UUIDs (normalised to lowercase)", () => {
  assert.deepEqual(parseProjectKey("3F2504E0-4F89-41D3-9A0C-0305E82C3301"), {
    kind: "id",
    value: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  });
});

test("parseProjectKey treats other keys as case-insensitive Project Code", () => {
  assert.deepEqual(parseProjectKey("prj-tbn_01"), { kind: "code", value: "PRJ-TBN_01" });
  assert.deepEqual(parseProjectKey("%20KERKOM-YUK%20"), { kind: "code", value: "KERKOM-YUK" });
});

test("parseProjectKey rejects malformed keys without throwing", () => {
  assert.equal(parseProjectKey("%E0%A4%A"), null);
  assert.equal(parseProjectKey("a"), null);
  assert.equal(parseProjectKey("bad code!"), null);
  assert.equal(parseProjectKey("x".repeat(41)), null);
  assert.equal(parseProjectKey(""), null);
  assert.equal(parseProjectKey(undefined), null);
});

test("projectDetailHref builds the canonical code URL", () => {
  assert.equal(projectDetailHref("PRJ-01"), "/projects/PRJ-01");
});
