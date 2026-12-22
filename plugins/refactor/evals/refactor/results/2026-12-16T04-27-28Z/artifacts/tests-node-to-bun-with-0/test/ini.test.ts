import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

test("values stay strings", () => {
  expect(parse("port = 8080\nname=api")).toStrictEqual({ port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expect(parse("# c\n\nk=v\n")).toStrictEqual({ k: "v" });
});

test("a line without = names its line number", () => {
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
