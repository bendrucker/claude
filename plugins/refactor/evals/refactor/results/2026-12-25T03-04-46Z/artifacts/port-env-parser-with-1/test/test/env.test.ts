import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first assignment of a variable", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands references to earlier variables, except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=https://${HOST}/x\nQUOTED=\"${HOST}\"\nRAW='${HOST}'\nUNSET=${NOPE}\n")).toEqual({
    HOST: "a.test",
    URL: "https://a.test/x",
    QUOTED: "a.test",
    RAW: "${HOST}",
    UNSET: "",
  });
});

test("keeps #, backslashes, backticks, and inner quotes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://a.test/#top\nTEXT="a\\nb"\nTICK=`x`\nCMD="a" --b "c d" e\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://a.test/#top",
    TEXT: "a\\nb",
    TICK: "`x`",
    CMD: '"a" --b "c d" e',
  });
});
