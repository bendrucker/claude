import { expect, test } from "bun:test";
import { formatBytes } from "./format-bytes";

test("formats bytes", () => {
  expect(formatBytes(10)).toBe("10 B");
});

test("formats kilobytes", () => {
  expect(formatBytes(1024)).toBe("1.0 KB");
});

test("throws", () => {
  expect(() => formatBytes(-1)).toThrow(RangeError);
});
