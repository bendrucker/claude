import { expect, test } from "bun:test";
import { parseDuration } from "./parse-duration";

test("parses each unit", () => {
  expect(parseDuration("5ms")).toBe(5);
  expect(parseDuration("2h")).toBe(7_200_000);
});

test.each(["", "7", "1d"])("throws for %p", (input) => {
  expect(() => parseDuration(input)).toThrow(SyntaxError);
});
