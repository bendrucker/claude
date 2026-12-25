import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first definition wins, so service values override appended defaults", () => {
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("expands ${NAME} except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "x", D: "${A}" });
});

test("keeps #, backslashes, and backticks literally", () => {
  expect(parse('COLOR=#1f6feb\nURL=a/b#c\nMSG="a\\nb"\nCMD=`x`\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "a/b#c",
    MSG: "a\\nb",
    CMD: "`x`",
  });
});
