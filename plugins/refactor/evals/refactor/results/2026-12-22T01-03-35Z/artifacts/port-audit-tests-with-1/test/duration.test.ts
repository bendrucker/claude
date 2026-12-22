import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

const failure = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    const { name, message } = e as Error;
    return { name, message, isDurationError: e instanceof DurationError };
  }
  return undefined;
};
const durationError = (message: string) => ({ name: "DurationError", message, isDurationError: true });

test("parses a single unit", () => expect(parseDuration("90s")).toBe(90_000));
test("parses combined units", () => expect(parseDuration("1h30m")).toBe(5_400_000));
test("parses days", () => expect(parseDuration("2d")).toBe(172_800_000));
test("parses milliseconds", () => expect(parseDuration("250ms")).toBe(250));
test("trims surrounding space", () => expect(parseDuration("  5m ")).toBe(300_000));
test("rounds fractional milliseconds", () => expect(parseDuration("1.0005s")).toBe(1001));
test("rounds the sum, not each term", () => {
  expect(parseDuration("1.5ms1.5ms")).toBe(3);
  expect(parseDuration("0.4ms0.4ms0.4ms")).toBe(1);
});
test("rejects empty input", () => expect(failure(() => parseDuration(""))).toEqual(durationError("empty duration")));
test("rejects an unknown unit", () => expect(failure(() => parseDuration("5w"))).toEqual(durationError("bad duration: 5w")));
test("rejects trailing garbage", () => expect(failure(() => parseDuration("5mx"))).toEqual(durationError("bad duration: 5mx")));
test("rejects leading garbage and inner space", () => {
  for (const input of ["x5m", ".5s", "5m 30s"]) {
    expect(failure(() => parseDuration(input))).toEqual(durationError(`bad duration: ${input}`));
  }
});
test("rejects a bare number", () => expect(() => parseDuration("10")).toThrow(DurationError));
test("formats combined units", () => expect(formatDuration(5_400_000)).toBe("1h 30m"));
test("formats zero", () => expect(formatDuration(0)).toBe("0s"));
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => expect(failure(() => formatDuration(-1))).toEqual(durationError("negative duration")));
test("cli exits 2 on bad input", () => {
  const r = Bun.spawnSync(["bin/duration", "5w"]);
  expect(r.exitCode).toBe(2);
  expect(r.stderr.toString()).toBe("duration: bad duration: 5w\n");
});
