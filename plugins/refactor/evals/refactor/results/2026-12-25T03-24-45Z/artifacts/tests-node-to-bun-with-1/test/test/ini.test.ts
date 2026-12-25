import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// toStrictEqual alone lets a null-prototype object match a plain one.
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
  // toThrow({ name, message }) compares only the message.
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
