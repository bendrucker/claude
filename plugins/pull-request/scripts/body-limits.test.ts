import { expect, test } from "bun:test";
import { bodyLimits } from "./body-limits";
import { LIMITS } from "./structure";

test("lists every limit the hook enforces", () => {
  const output = bodyLimits();
  for (const limit of Object.values(LIMITS)) {
    expect(output).toContain(`: ${limit}`);
  }
  expect(output.split("\n")).toHaveLength(Object.keys(LIMITS).length + 2);
});

test("names the evidence requirement", () => {
  expect(bodyLimits()).toContain("`## Evidence`");
});
