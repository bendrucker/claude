import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first duplicate, so service settings beat base.env", () => {
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("keeps # and backslashes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nMSG="a\\nb"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    MSG: "a\\nb",
  });
});

test("expands ${NAME} except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "${A}" });
});
