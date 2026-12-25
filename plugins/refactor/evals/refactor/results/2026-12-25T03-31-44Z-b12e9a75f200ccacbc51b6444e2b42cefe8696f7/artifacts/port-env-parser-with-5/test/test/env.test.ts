import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first definition of a name wins", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("keeps # and backslashes as written", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://a.test/x#y\nMSG="a\\nb"\nB=`x` # y\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://a.test/x#y",
    MSG: "a\\nb",
    B: "`x` # y",
  });
});

test("expands ${NAME} except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "x", D: "${A}" });
});

test("does not read 'name: value' as a variable", () => {
  expect(parse("note: hello\n")).toEqual({});
});
