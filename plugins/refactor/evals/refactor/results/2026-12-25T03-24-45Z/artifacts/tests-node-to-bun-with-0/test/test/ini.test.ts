import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

function thrownBy(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a throw");
}

// toStrictEqual accepts a null-prototype object, so check the prototype separately.
function expectPlainObject(actual: object, expected: Record<string, string>) {
  expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
  expect(actual).toStrictEqual(expected);
}

test("values stay strings", () => {
  expectPlainObject(parse("port = 8080\nname=api"), { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectPlainObject(parse("# c\n\nk=v\n"), { k: "v" });
});

test("a line without = names its line number", () => {
  const { name, message } = thrownBy(() => parse("a=1\nbroken"));
  expect({ name, message }).toStrictEqual({ name: "SyntaxError", message: "line 2: expected key=value" });
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
