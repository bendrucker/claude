import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test.each(["v1.3.0-rc.1", "v1.3.0-foo_bar", "v01.03.00"])("counts %s as a release", (tag) => {
  expect(nextTag(["v1.2.0", tag])).toBe("v1.3.1");
});

test.each(["v1.3.0+build", "=1.3.0", "1.3.0beta", "1.3"])("ignores %s", (tag) => {
  expect(nextTag(["v1.2.0", tag])).toBe("v1.2.1");
});
