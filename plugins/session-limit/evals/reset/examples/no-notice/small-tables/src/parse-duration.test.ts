import { expect, test } from "bun:test";
import { parseDuration } from "./parse-duration";

const cases = [
  ["1s", 1000],
  ["1m", 60_000],
] as const;

test.each(cases)("parses %p as %p", (input, expected) => {
  expect(parseDuration(input)).toBe(expected);
});

test("throws", () => {
  expect(() => parseDuration("1d")).toThrow(SyntaxError);
});
