import { expect, test } from "bun:test";
import { formatBytes } from "./format-bytes";

const cases: [number, string][] = [
  [0, "0 B"],
  [1024, "1.0 KB"],
  [1024 ** 5, "1024.0 TB"],
];

test.each(cases)("formats %p as %p", (bytes, expected) => {
  expect(formatBytes(bytes)).toBe(expected);
});

test("throws for negative bytes", () => {
  expect(() => formatBytes(-1)).toThrow(RangeError);
});
