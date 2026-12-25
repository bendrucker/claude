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
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\nE=${MISSING}z\n")).toEqual({
    A: "x",
    B: "x/y",
    C: "x",
    D: "${A}",
    E: "z",
  });
});

test("keeps #, %, backslashes, and inner quotes in values", () => {
  expect(parse(String.raw`COLOR=#1f6feb
URL=https://example.test/a%20b#install
GREETING="Welcome back\nto the queue"
JSON='{"a": "it's"}'
`)).toEqual({
    COLOR: "#1f6feb",
    URL: "https://example.test/a%20b#install",
    GREETING: String.raw`Welcome back\nto the queue`,
    JSON: `{"a": "it's"}`,
  });
});
