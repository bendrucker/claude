import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test.each([
  ["v2.0.0-rc.1", "v2.0.1"],
  ["v2.0.0-rc_1", "v2.0.1"],
  ["v2026.01.05", "v2026.1.6"],
  ["v2.0.0+build", "v1.0.1"],
  ["v2.0.0rc1", "v1.0.1"],
])("with v1.0.0 and %s, the next tag is %s", (tag, next) => {
  expect(nextTag(["v1.0.0", tag])).toBe(next);
});

test("throws when no tag is a release", () => {
  expect(() => nextTag(["junk"])).toThrow(TypeError);
});
