import { expect, test } from "bun:test";
import { nextTag } from "./release";
import { latest } from "./version";

test("counts zero-padded tags", () => {
  expect(nextTag(["v2024.12.1", "v2025.01.05"])).toBe("v2025.1.6");
});

test("orders prereleases by semver precedence", () => {
  expect(latest(["1.0.0", "1.0.0-rc.1"])).toBe("1.0.0");
  expect(latest(["1.0.0-rc.10", "1.0.0-rc.2"])).toBe("1.0.0-rc.10");
});

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});
