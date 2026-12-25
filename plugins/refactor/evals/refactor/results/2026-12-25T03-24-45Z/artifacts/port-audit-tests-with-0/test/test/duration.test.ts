import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

const error = (message: string) => expect.objectContaining({ name: "DurationError", message });

test("parses a single unit", () => expect(parseDuration("90s")).toBe(90_000));
test("parses combined units", () => expect(parseDuration("1h30m")).toBe(5_400_000));
test("parses days", () => expect(parseDuration("2d")).toBe(172_800_000));
test("parses milliseconds", () => expect(parseDuration("250ms")).toBe(250));
test("trims surrounding space", () => expect(parseDuration("  5m ")).toBe(300_000));
test("rounds fractional milliseconds", () => expect(parseDuration("1.0005s")).toBe(1001));
test("rounds the total, not each term", () => expect(parseDuration("0.4ms0.4ms0.4ms")).toBe(1));
test("rejects empty input", () => expect(() => parseDuration("")).toThrow(error("empty duration")));
test("rejects an unknown unit", () => expect(() => parseDuration("5w")).toThrow(error("bad duration: 5w")));
test("rejects trailing garbage", () => expect(() => parseDuration("5mx")).toThrow(error("bad duration: 5mx")));
test("rejects leading garbage", () => expect(() => parseDuration("x5m")).toThrow(error("bad duration: x5m")));
test("rejects space between terms", () => expect(() => parseDuration("5m 30s")).toThrow(error("bad duration: 5m 30s")));
test("rejects a bare number", () => expect(() => parseDuration("10")).toThrow(DurationError));
test("formats combined units", () => expect(formatDuration(5_400_000)).toBe("1h 30m"));
test("formats zero", () => expect(formatDuration(0)).toBe("0s"));
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => expect(() => formatDuration(-1)).toThrow(error("negative duration")));
test("cli formats a duration", () => {
  const r = Bun.spawnSync(["bin/duration", "90s"]);
  expect(r.exitCode).toBe(0);
  expect(r.stdout.toString()).toBe("1m 30s\n");
});
test("cli does not swallow a leading --", () => {
  const r = Bun.spawnSync(["bin/duration", "--", "5s"]);
  expect(r.exitCode).toBe(2);
  expect(r.stderr.toString()).toBe("duration: bad duration: --\n");
});
test("cli exits 2 on bad input", () => {
  const r = Bun.spawnSync(["bin/duration", "5w"]);
  expect(r.exitCode).toBe(2);
  expect(r.stderr.toString()).toBe("duration: bad duration: 5w\n");
});
