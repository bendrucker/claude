import { test, expect } from "bun:test";
import { parse } from "../src/ini.js";

test("values stay strings", () => {
  expect(parse("port = 8080\nname=api")).toStrictEqual({ port: "8080", name: "api" });
});

test("comments and blank lines are skipped", () => {
  expect(parse("# c\n\nk=v\n")).toStrictEqual({ k: "v" });
});

test("a line without = names its line number", () => {
  let err: any;
  try {
    parse("a=1\nbroken");
  } catch (e) {
    err = e;
  }
  expect(err).toBeInstanceOf(Error);
  expect(err.name).toBe("SyntaxError");
  expect(err.message).toBe("line 2: expected key=value");
});

test("a leading = is rejected", () => {
  expect(() => parse("=v")).toThrow(/line 1/);
});
