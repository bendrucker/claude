import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual alone accepts a null-prototype object, so check the prototype too.
function expectPlainObject(actual: object, expected: Record<string, string>) {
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
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  // Match the stringified error: toThrow(regex) also accepts a thrown plain object.
  expect(String(thrownBy(() => parse("=v")))).toMatch(/line 1/);
});
