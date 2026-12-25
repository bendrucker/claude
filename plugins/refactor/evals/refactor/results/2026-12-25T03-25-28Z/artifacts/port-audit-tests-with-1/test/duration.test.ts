import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

function expectDurationError(fn: () => unknown, message: string) {
  let error: unknown;
  try {
    fn();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(DurationError);
  expect((error as Error).name).toBe("DurationError");
  expect((error as Error).message).toBe(message);
}

function cli(...args: string[]) {
  const r = Bun.spawnSync(["bin/duration", ...args]);
  return { status: r.exitCode, stdout: r.stdout.toString(), stderr: r.stderr.toString() };
}

test("parses a single unit", () => expect(parseDuration("90s")).toBe(90_000));
test("parses combined units", () => expect(parseDuration("1h30m")).toBe(5_400_000));
test("parses days", () => expect(parseDuration("2d")).toBe(172_800_000));
test("parses milliseconds", () => expect(parseDuration("250ms")).toBe(250));
test("trims surrounding space", () => expect(parseDuration("  5m ")).toBe(300_000));
test("rounds fractional milliseconds", () => expect(parseDuration("1.0005s")).toBe(1001));
test("rounds the total, not each part", () => {
  expect(parseDuration("1.5ms1.5ms")).toBe(3);
  expect(parseDuration("0.4ms0.4ms0.4ms")).toBe(1);
});
test("rejects empty input", () => expectDurationError(() => parseDuration(""), "empty duration"));
test("rejects an unknown unit", () => expectDurationError(() => parseDuration("5w"), "bad duration: 5w"));
test.each(["5mx", "x5m", "5m 30s", ".5s", "-5m"])("rejects text around valid parts: %s", (text) =>
  expectDurationError(() => parseDuration(text), `bad duration: ${text}`));
test("rejects a bare number", () => expectDurationError(() => parseDuration("10"), "bad duration: 10"));
test("formats combined units", () => expect(formatDuration(5_400_000)).toBe("1h 30m"));
test("formats zero", () => expect(formatDuration(0)).toBe("0s"));
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => expectDurationError(() => formatDuration(-1), "negative duration"));
test("cli prints the formatted duration", () =>
  expect(cli("90m")).toEqual({ status: 0, stdout: "1h 30m\n", stderr: "" }));
test("cli exits 2 on bad input", () =>
  expect(cli("5w")).toEqual({ status: 2, stdout: "", stderr: "duration: bad duration: 5w\n" }));
