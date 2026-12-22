import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

function thrown(fn: () => unknown): Error {
  try {
    fn();
  } catch (e) {
    return e as Error;
  }
  throw new Error("expected function to throw");
}

test("values stay strings", () => {
  expect(parse("port = 8080\nname=api")).toStrictEqual({ port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expect(parse("# c\n\nk=v\n")).toStrictEqual({ k: "v" });
});

test("a line without = names its line number", () => {
  const err = thrown(() => parse("a=1\nbroken"));
  expect(err.name).toBe("SyntaxError");
  expect(err.message).toBe("line 2: expected key=value");
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
