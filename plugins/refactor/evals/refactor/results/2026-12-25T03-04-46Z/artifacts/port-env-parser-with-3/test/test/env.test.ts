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
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=https://${HOST}/x\nQUOTED=\"${HOST}\"\nRAW='${HOST}'\nUNSET=${NOPE}\n")).toEqual({
    HOST: "a.test",
    URL: "https://a.test/x",
    QUOTED: "a.test",
    RAW: "${HOST}",
    UNSET: "",
  });
});

test("reads #, backslashes, and backticks in values literally", () => {
  expect(parse('COLOR=#1f6feb\nDOCS=/start#install\nGREETING="a\\nb"\nDIR=C:\\\nCMD=`date`\n')).toEqual({
    COLOR: "#1f6feb",
    DOCS: "/start#install",
    GREETING: "a\\nb",
    DIR: "C:\\",
    CMD: "`date`",
  });
});
