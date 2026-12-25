import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("counts tags whose prerelease text semver rejects", () => {
  expect(nextTag(["v1.2.0", "v1.3.0-rc_1"])).toBe("v1.3.1");
});

test("ignores release tags with build metadata", () => {
  expect(nextTag(["v1.2.0", "v1.3.0+5"])).toBe("v1.2.1");
});
