import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first assignment and treats # and \\ as text", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nNOTE="a\\nb"\nPOOL=20\nPOOL=5\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    NOTE: "a\\nb",
    POOL: "20",
  });
});

test("expands ${VAR} except after a single quote", () => {
  expect(parse("A=1\nB=${A}/x\nC='${A}'\n")).toEqual({ A: "1", B: "1/x", C: "${A}" });
});
