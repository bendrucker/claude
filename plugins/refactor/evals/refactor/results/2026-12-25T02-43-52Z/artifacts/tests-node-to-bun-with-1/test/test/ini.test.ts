import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual does not tell a null-prototype object from a plain one, so check the prototype too.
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
  // toThrow with an Error or string would not check the name.
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  let thrown: unknown;
  try {
    parse("=v");
  } catch (error) {
    thrown = error;
  }
  // Match the stringified value: toThrow(regex) would also accept a plain object with a message.
  expect(String(thrown)).toMatch(/line 1/);
});
