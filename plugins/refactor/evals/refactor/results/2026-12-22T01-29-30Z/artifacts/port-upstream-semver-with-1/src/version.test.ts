import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("counts tags with leading zeros", () => {
  expect(nextTag(["v2024.01.15", "v2023.12.01"])).toBe("v2024.1.16");
});

test("bumps past the newest prerelease", () => {
  expect(nextTag(["v1.2.0", "v1.3.0-rc.1"])).toBe("v1.3.1");
});
