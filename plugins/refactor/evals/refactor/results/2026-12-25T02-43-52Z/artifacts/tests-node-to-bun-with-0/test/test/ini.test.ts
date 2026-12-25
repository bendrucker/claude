import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

test("values stay strings", () => {
  const result = parse("port = 8080\nname=api");
  expect(result).toStrictEqual({ port: "8080", name: "api" });
  expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
});

test("comments and blank lines are skipped", () => {
  const result = parse("# c\n\nk=v\n");
  expect(result).toStrictEqual({ k: "v" });
  expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
});

test("a line without = names its line number", () => {
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
