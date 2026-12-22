import { expect, test } from "bun:test";
import { parseSize, UsageError } from "../src/size";

test("units", () => {
  expect(parseSize("2048")).toBe(2048);
  expect(parseSize("1KB")).toBe(1024);
});

test("rejects garbage", () => {
  expect(() => parseSize("lots")).toThrow(UsageError);
});
