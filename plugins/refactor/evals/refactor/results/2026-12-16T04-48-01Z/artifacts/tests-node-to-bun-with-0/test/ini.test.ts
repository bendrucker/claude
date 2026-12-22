import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

// node's assert.deepStrictEqual also compares prototypes; bun's toStrictEqual
// does not, so check the prototype explicitly to keep the same strictness.
function expectParsed(text: string, expected: Record<string, string>) {
  const actual = parse(text);
  expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
  expect(actual).toStrictEqual(expected);
}

test("values stay strings", () => {
  expectParsed("port = 8080\nname=api", { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectParsed("# c\n\nk=v\n", { k: "v" });
});

test("a line without = names its line number", () => {
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
