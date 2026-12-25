import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("counts zero-padded tags", () => {
  expect(nextTag(["v2023.12.01", "v2024.01.05"])).toBe("v2024.1.6");
});

test("ignores build metadata, trailing hyphens, and loose spellings", () => {
  expect(nextTag(["v1.0.0", "v2.0.0+build", "v3.0.0-", "v4.0.0rc1", "=5.0.0"])).toBe("v1.0.1");
});
