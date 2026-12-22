import { expect, test } from "bun:test";
import { nextTag } from "./release";
import { latest } from "./version";

test("bumps the patch of the newest tag", () => {
  expect(nextTag(["v1.2.0", "v1.10.0", "v1.9.3", "junk"])).toBe("v1.10.1");
});

test("orders prereleases per semver", () => {
  expect(latest(["v1.0.0", "v1.0.0-rc.1"])).toBe("v1.0.0");
  expect(latest(["v1.0.0-rc.2", "v1.0.0-rc.10"])).toBe("v1.0.0-rc.10");
});
