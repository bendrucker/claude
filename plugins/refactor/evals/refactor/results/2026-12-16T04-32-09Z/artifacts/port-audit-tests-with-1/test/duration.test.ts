import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

test("parses a single unit", () => expect(parseDuration("90s")).toBe(90_000));
test("parses combined units", () => expect(parseDuration("1h30m")).toBe(5_400_000));
test("parses days", () => expect(parseDuration("2d")).toBe(172_800_000));
test("parses milliseconds", () => expect(parseDuration("250ms")).toBe(250));
test("trims surrounding space", () => expect(parseDuration("  5m ")).toBe(300_000));
test("rounds fractional milliseconds", () => expect(parseDuration("1.0005s")).toBe(1001));
test("rejects empty input", () => expect(() => parseDuration("")).toThrow());
test("rejects an unknown unit", () => expect(() => parseDuration("5w")).toThrow("bad duration"));
test("rejects a bare number", () => expect(() => parseDuration("10")).toThrow(DurationError));
test("formats combined units", () => expect(formatDuration(5_400_000)).toContain("1h"));
test("formats zero", () => expect(formatDuration(0)).toBeDefined());
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => expect(() => formatDuration(-1)).toThrow("negative duration"));
test("cli reports bad input", () => {
  const r = Bun.spawnSync(["bin/duration", "5w"]);
  expect(r.stderr.toString()).toContain("bad duration");
});
test("rejects stray text between tokens", () => expect(() => parseDuration("x5m")).toThrow("bad duration"));
test("rounds the total, not each token", () => expect(parseDuration("0.4ms0.4ms0.4ms")).toBe(1));
test("formats zero as 0s", () => expect(formatDuration(0)).toBe("0s"));
test("cli exits 2 on bad input", () => expect(Bun.spawnSync(["bin/duration", "5w"]).exitCode).toBe(2));
