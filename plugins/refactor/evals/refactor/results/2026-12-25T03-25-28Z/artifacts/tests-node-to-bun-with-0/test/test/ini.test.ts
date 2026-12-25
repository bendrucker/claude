import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

function expectParsed(text: string, expected: Record<string, string>) {
  const actual = parse(text);
  expect(actual).toStrictEqual(expected);
  // Bun's toStrictEqual accepts a null-prototype object here; assert.deepStrictEqual did not.
  expect(Object.getPrototypeOf(actual)).toBe(Object.prototype);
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
  // The regex alone also matches a thrown plain object with a message.
  expect(() => parse("=v")).toThrow(Error);
});
