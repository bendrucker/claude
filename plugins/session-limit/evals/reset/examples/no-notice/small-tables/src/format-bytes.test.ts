import { expect, test } from "bun:test";
import { formatBytes } from "./format-bytes";

const sizes = [0, 1, 512, 1023];

test("formats bytes", () => {
  expect(sizes.map(formatBytes)).toEqual(["0 B", "1 B", "512 B", "1023 B"]);
});

test.each([-1, -2])("throws for %p", (bytes) => {
  expect(() => formatBytes(bytes)).toThrow(RangeError);
});
