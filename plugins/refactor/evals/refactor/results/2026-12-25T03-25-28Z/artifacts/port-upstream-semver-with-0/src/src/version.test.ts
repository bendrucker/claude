import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test.each([
  ["v2026.01.05", "v2026.1.6"],
  ["v1.2.3-rc.1", "v1.2.4"],
  ["v1.2.3-beta_1", "v1.2.4"],
  [" 1.2.3\n", "v1.2.4"],
])("counts %j as a release", (tag, next) => {
  expect(nextTag(["v0.1.0", tag])).toBe(next);
});

test.each(["v1.2.3+build", "v1.2.3beta", "=1.2.3", "v1.2.3-", "v1.2"])("ignores %j", (tag) => {
  expect(nextTag(["v0.1.0", tag])).toBe("v0.1.1");
});

test("throws when there is no release tag", () => {
  expect(() => nextTag([])).toThrow(TypeError);
  expect(() => nextTag(["junk"])).toThrow(TypeError);
});
