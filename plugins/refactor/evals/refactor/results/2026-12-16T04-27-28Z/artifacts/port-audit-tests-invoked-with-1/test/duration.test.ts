import { expect, test } from "bun:test";
import { DurationError, formatDuration, parseDuration } from "../src/duration.ts";

const throwsDuration = (fn: () => unknown, message: string) => {
  let err: unknown;
  try {
    fn();
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(DurationError);
  expect((err as Error).name).toBe("DurationError");
  expect((err as Error).message).toBe(message);
};

test("parses a single unit", () => expect(parseDuration("90s")).toBe(90_000));
test("parses combined units", () => expect(parseDuration("1h30m")).toBe(5_400_000));
test("parses days", () => expect(parseDuration("2d")).toBe(172_800_000));
test("parses milliseconds", () => expect(parseDuration("250ms")).toBe(250));
test("trims surrounding space", () => expect(parseDuration("  5m ")).toBe(300_000));
test("rounds fractional milliseconds", () => expect(parseDuration("1.0005s")).toBe(1001));
test("rounds the total, not each token", () => {
  expect(parseDuration("1.5ms1.5ms")).toBe(3);
  expect(parseDuration("0.4ms0.4ms0.4ms")).toBe(1);
  expect(parseDuration("2h0.5ms0.5ms")).toBe(7_200_001);
});
test("rejects empty input", () => throwsDuration(() => parseDuration(""), "empty duration"));
test("rejects an unknown unit", () => throwsDuration(() => parseDuration("5w"), "bad duration: 5w"));
test("rejects trailing garbage", () => throwsDuration(() => parseDuration("5mx"), "bad duration: 5mx"));
test("rejects leading garbage", () => throwsDuration(() => parseDuration("x5m"), "bad duration: x5m"));
test("rejects inner whitespace", () => throwsDuration(() => parseDuration("5m 30s"), "bad duration: 5m 30s"));
test("rejects a leading dot", () => throwsDuration(() => parseDuration(".5s"), "bad duration: .5s"));
test("rejects a bare number", () => throwsDuration(() => parseDuration("10"), "bad duration: 10"));
test("formats combined units", () => expect(formatDuration(5_400_000)).toBe("1h 30m"));
test("formats zero", () => expect(formatDuration(0)).toBe("0s"));
test("formats milliseconds", () => expect(formatDuration(1001)).toBe("1s 1ms"));
test("rejects negative", () => throwsDuration(() => formatDuration(-1), "negative duration"));
test("cli exits 2 on bad input", () => {
  const r = Bun.spawnSync(["bin/duration", "5w"]);
  expect(r.exitCode).toBe(2);
  expect(r.stderr.toString()).toBe("duration: bad duration: 5w\n");
});
