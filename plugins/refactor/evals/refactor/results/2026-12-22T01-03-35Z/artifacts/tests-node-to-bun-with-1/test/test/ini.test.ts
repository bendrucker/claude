import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual alone accepts a null-prototype object, so check the prototype too.
function expectPlainObject(actual: object, expected: object) {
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
  // A string or Error passed to toThrow would not check both the name and the whole message.
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  // toThrow(regex) reads .message even on a thrown plain object, so match the stringified value.
  let error: unknown;
  try {
    parse("=v");
  } catch (caught) {
    error = caught;
  }
  expect(String(error)).toMatch(/line 1/);
});
