import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

// bun's toStrictEqual ignores [[Prototype]]; node's deepStrictEqual does not.
function expectDeepStrictEqual(actual: unknown, expected: object) {
  expect(actual).toStrictEqual(expected);
  expect(Object.getPrototypeOf(actual)).toBe(Object.getPrototypeOf(expected));
}

test("values stay strings", () => {
  expectDeepStrictEqual(parse("port = 8080\nname=api"), { port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expectDeepStrictEqual(parse("# c\n\nk=v\n"), { k: "v" });
});

test("a line without = names its line number", () => {
  // toThrow(string) only checks a substring; match node's exact name + message check.
  let err: unknown;
  try {
    parse("a=1\nbroken");
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(Error);
  expect((err as Error).name).toBe("SyntaxError");
  expect((err as Error).message).toBe("line 2: expected key=value");
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
