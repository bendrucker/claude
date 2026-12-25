import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first assignment of a name", () => {
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("keeps # and backslashes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nMSG="a\\nb"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    MSG: "a\\nb",
  });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("A=1\nB=${A}/x\nC='${A}'\n")).toEqual({ A: "1", B: "1/x", C: "${A}" });
});

test("allows a tab before =", () => {
  expect(parse("PORT\t=8080\n")).toEqual({ PORT: "8080" });
});
