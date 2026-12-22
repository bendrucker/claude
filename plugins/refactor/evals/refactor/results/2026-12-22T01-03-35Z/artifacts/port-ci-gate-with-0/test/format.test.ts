import { expect, test } from "bun:test";
import { formatTotal } from "../src/format";

test("formats cents with the default separator", () => {
  expect(formatTotal("Grocer", -1250)).toBe("Grocer,-12.50");
});

test("applies a separator and currency", () => {
  expect(formatTotal("Grocer", 1999, { sep: "\t", currency: "$" })).toBe("Grocer\t$19.99");
});
