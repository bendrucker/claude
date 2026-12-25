import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

function expectDurationError(run: () => unknown, message: string) {
  let error: unknown;
  try {
    run();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(DurationError);
  expect((error as DurationError).name).toBe("DurationError");
  expect((error as DurationError).message).toBe(message);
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
test("rejects trailing garbage", () => expectDurationError(() => parseDuration("5mx"), "bad duration: 5mx"));
test.each(["x5m", ".5s", "-5m", "5m 30s"])("rejects unparsed text in %p", (text) =>
  expectDurationError(() => parseDuration(text), `bad duration: ${text}`));
test("rejects a bare number", () => expect(() => parseDuration("10")).toThrow(DurationError));
test("formats combined units", () => expect(formatDuration(5_400_000)).toBe("1h 30m"));
test("formats zero", () => expect(formatDuration(0)).toBe("0s"));
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => expectDurationError(() => formatDuration(-1), "negative duration"));
test("cli exits 2 on bad input", () => {
  const r = Bun.spawnSync(["bin/duration", "5w"]);
  expect(r.exitCode).toBe(2);
  expect(r.stderr.toString()).toBe("duration: bad duration: 5w\n");
});
