import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// bun's toStrictEqual ignores a null prototype, so check the prototype separately.
function expectPlainObject(actual: unknown, expected: Record<string, string>) {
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
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
  // The regex alone also accepts a thrown non-Error that has a message.
  expect(() => parse("=v")).toThrow(Error);
});
