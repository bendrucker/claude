import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test.each([
  ["v2.0.0-rc.1", "v2.0.1"],
  ["v2.0.0-rc_1", "v2.0.1"],
  ["v2026.01.05", "v2026.1.6"],
])("counts %s as a release tag", (tag, next) => {
  expect(nextTag(["v1.0.0", tag])).toBe(next);
});

test.each(["v2.0.0+5", "v2.0.0beta", "=2.0.0", "v2.0.0-", "v2.0"])("ignores %s", (tag) => {
  expect(nextTag(["v1.0.0", tag])).toBe("v1.0.1");
});
