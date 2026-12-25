import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first duplicate wins", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "x", D: "${A}" });
});
