import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// bun's toStrictEqual accepts a null prototype, so check the prototype too.
function expectPlainObject(actual: object, expected: Record<string, string>): void {
  expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
  expect(actual).toStrictEqual(expected);
}

function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected a throw");
}

test("values stay strings", () => {
  expectPlainObject(parse("port = 8080\nname=api"), { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectPlainObject(parse("# c\n\nk=v\n"), { k: "v" });
});

test("a line without = names its line number", () => {
  // String(error) is "name: message", so this pins both exactly.
  expect(String(thrownBy(() => parse("a=1\nbroken")))).toBe("SyntaxError: line 2: expected key=value");
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
