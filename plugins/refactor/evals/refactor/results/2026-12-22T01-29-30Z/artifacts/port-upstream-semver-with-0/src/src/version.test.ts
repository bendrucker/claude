import { expect, test } from "bun:test";
import { nextTag } from "./release";
import { latest } from "./version";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("counts zero-padded tags", () => {
  expect(nextTag(["v2024.01.09", "v2024.01.15"])).toBe("v2024.1.16");
});

test("ignores tags that only resemble a version", () => {
  expect(nextTag(["v1.2.0", "v1.3.0beta", "=1.4.0", "v1.5.0+build"])).toBe("v1.2.1");
});

test("orders prereleases by semver precedence", () => {
  expect(latest(["1.0.0-rc.10", "1.0.0-rc.2"])).toBe("1.0.0-rc.10");
  expect(latest(["1.0.0", "1.0.0-rc.1"])).toBe("1.0.0");
});
