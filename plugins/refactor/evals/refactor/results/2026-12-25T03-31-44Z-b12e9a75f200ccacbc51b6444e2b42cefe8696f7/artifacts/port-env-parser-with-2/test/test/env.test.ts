import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first value of a repeated key", () => {
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("keeps # and backslashes literally", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://a.test/x#y\nGREETING="a\\nb"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://a.test/x#y",
    GREETING: "a\\nb",
  });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "x", D: "${A}" });
});
