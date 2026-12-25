import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first key, expands references, and leaves # and \\n as written", () => {
  const text = 'A=x\nB=${A}/y\nC=#1f6feb\nD=http://h/p#frag\nE="a\\nb"\nF=\'${A}\'\nA=default\n';
  expect(parse(text)).toEqual({ A: "x", B: "x/y", C: "#1f6feb", D: "http://h/p#frag", E: "a\\nb", F: "${A}" });
});
