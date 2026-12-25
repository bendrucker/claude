import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual alone accepts a null-prototype result, so the prototype is checked separately.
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
  // A string or Error argument to toThrow would not check both name and exact message.
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  // Match the stringified error: toThrow(regex) would accept any object with a matching message.
  let thrown: unknown;
  try {
    parse("=v");
  } catch (error) {
    thrown = error;
  }
  expect(String(thrown)).toMatch(/line 1/);
});
