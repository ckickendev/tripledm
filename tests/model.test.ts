import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pickSubmission, validateModel } from "../shared/model.ts";
import { MODEL_POLICY } from "../shared/policy.ts";

const good = JSON.parse(readFileSync(new URL("../public/models/espresso/model.json", import.meta.url), "utf8"));

test("the espresso model follows the rules", () => assert.deepEqual(validateModel(good), []));

for (const field of ["sources", "limits", "aiMistakes", "license", "author", "thirdParty", "reviewNote"]) {
  test(`a model without ${field} is refused`, () => {
    const { [field]: _, ...rest } = good;
    assert.equal(validateModel(rest).length, 1);
  });
}
test("a source must be a real web address", () => {
  assert.equal(validateModel({ ...good, sources: [{ title: "x", note: "y", url: "javascript:alert(1)" }] }).length, 1);
});
test("text that is only spaces is refused", () => assert.equal(validateModel({ ...good, title: "  " }).length, 1));
test("input that is not an object is refused", () => {
  for (const bad of [null, "x", [], undefined]) assert.equal(validateModel(bad).length, 1);
});
test("a submission cannot set repo-only fields", () => {
  const picked = pickSubmission({ ...good, extra: 1 } as never);
  assert.ok(!("startHash" in picked) && !("extra" in picked) && !("chart" in picked));
});

test("_headers limits repository models like submitted ones, and keeps frames on this site", () => {
  const lines = readFileSync(new URL("../public/_headers", import.meta.url), "utf8").split("\n");
  const policy = (path: string) => lines.slice(lines.indexOf(path) + 1).find((l) => l.startsWith("  Content-Security-Policy: "))?.trim();
  assert.equal(policy("/models/*"), `Content-Security-Policy: ${MODEL_POLICY}`);
  assert.equal(policy("/*"), "Content-Security-Policy: frame-src 'self'");
});
