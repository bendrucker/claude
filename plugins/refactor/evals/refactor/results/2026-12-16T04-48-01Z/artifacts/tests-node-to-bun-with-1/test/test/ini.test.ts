import { expect, test } from "bun:test";
import { parse } from "../src/ini.js";

// bun's toStrictEqual ignores prototypes; node's deepStrictEqual compared them.
function expectParsed(actual: unknown, expected: Record<string, string>) {
  expect(actual).toStrictEqual(expected);
  expect(Object.getPrototypeOf(actual)).toBe(Object.getPrototypeOf(expected));
}

test("values stay strings", () => {
  expectParsed(parse("port = 8080\nname=api"), { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectParsed(parse("# c\n\nk=v\n"), { k: "v" });
});

test("a line without = names its line number", () => {
  expect(() => parse("a=1\nbroken")).toThrow(
    expect.objectContaining({ name: "SyntaxError", message: "line 2: expected key=value" }),
  );
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
