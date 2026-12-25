import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test.each([
  ["v1.2.3-rc.1", "v1.2.4"],
  ["v2024.01.05", "v2024.1.6"],
  ["v1.2.3-foo_bar", "v1.2.4"],
])("counts %s as a release", (tag, next) => {
  expect(nextTag(["v0.0.1", tag])).toBe(next);
});

test.each(["v1.2.3+build", "=1.2.3", "v1.2.3beta", "v1.2"])("ignores %s", (tag) => {
  expect(nextTag(["v0.0.1", tag])).toBe("v0.0.2");
});
