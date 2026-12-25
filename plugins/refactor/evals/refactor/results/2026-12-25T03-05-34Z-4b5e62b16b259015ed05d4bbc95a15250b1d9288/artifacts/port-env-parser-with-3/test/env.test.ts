import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first assignment wins", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("A=1\nB=${A}/x\nC=\"${A}\"\nD='${A}'\nE=${NOPE}\n")).toEqual({
    A: "1",
    B: "1/x",
    C: "1",
    D: "${A}",
    E: "",
  });
});

test("keeps #, quotes, and backslashes in values as written", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nMSG="a\\nb"\nDIR=C:\\dir\\\nQ="it\'s"\nexport EMPTY=\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    MSG: "a\\nb",
    DIR: "C:\\dir\\",
    Q: "it's",
    EMPTY: "",
  });
});
