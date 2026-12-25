import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the behavior the config files rely on", () => {
  const text = 'A=first\nA=second\nCOLOR=#1f6feb\nURL=https://x.test/#top\nREF=${A}/b\nRAW=\'${A}\'\nMSG="a\\nb"\n';
  expect(parse(text)).toEqual({
    A: "first",
    COLOR: "#1f6feb",
    URL: "https://x.test/#top",
    REF: "first/b",
    RAW: "${A}",
    MSG: "a\\nb",
  });
});
