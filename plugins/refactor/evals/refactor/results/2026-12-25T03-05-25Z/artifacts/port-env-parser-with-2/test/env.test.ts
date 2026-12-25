import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first value, so appended defaults don't override", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands ${VAR} except inside single quotes", () => {
  expect(parse("A=x\nB=${A}/y\nC=\"${A}\"\nD='${A}'\nE=${NONE}\n")).toEqual({ A: "x", B: "x/y", C: "x", D: "${A}", E: "" });
});

test("keeps # and backslash escapes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nGREETING="hi\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    GREETING: "hi\\nthere",
  });
});
