import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { pickSubmission, validateModel } from "../shared/model.ts";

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
