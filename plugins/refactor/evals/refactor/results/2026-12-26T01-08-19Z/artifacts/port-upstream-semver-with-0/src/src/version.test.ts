import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("bumps past the core version when the newest tag is a prerelease", () => {
  expect(nextTag(["v1.2.2", "v1.2.3-rc.1"])).toBe("v1.2.4");
});

test("counts zero-padded tags", () => {
  expect(nextTag(["v1.0.0", "v2024.01.05"])).toBe("v2024.1.6");
});

test("ignores four-part tags", () => {
  expect(nextTag(["v1.0.0", "v1.2.10.4"])).toBe("v1.0.1");
});
