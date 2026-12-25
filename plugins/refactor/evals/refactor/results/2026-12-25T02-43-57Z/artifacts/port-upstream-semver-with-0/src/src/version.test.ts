import { expect, test } from "bun:test";
import { nextTag } from "./release";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("counts zero-padded tags", () => {
  expect(nextTag(["v2025.12.30", "v2026.01.05"])).toBe("v2026.1.6");
});
