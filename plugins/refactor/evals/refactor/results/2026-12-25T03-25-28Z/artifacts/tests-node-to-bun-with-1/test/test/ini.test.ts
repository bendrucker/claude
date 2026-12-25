import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual treats a null-prototype object as equal to a plain one, so check the prototype too.
function expectPlainObject(actual: object, expected: object) {
  expect(actual).toStrictEqual(expected);
  expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
}

test("values stay strings", () => {
  expectPlainObject(parse("port = 8080\nname=api"), { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectPlainObject(parse("# c\n\nk=v\n"), { k: "v" });
});

test("a line without = names its line number", () => {
  // toThrow(new SyntaxError(...)) compares only the message; objectContaining also checks the name.
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
