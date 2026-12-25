import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first definition of a variable", () => {
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=${HOST}/cb\nQUOTED=\"${HOST}\"\nRAW='${HOST}'\nMISSING=${NOPE}\n")).toEqual({
    HOST: "a.test",
    URL: "a.test/cb",
    QUOTED: "a.test",
    RAW: "${HOST}",
    MISSING: "",
  });
});

test("takes #, backslashes, and inner quotes in a value literally", () => {
  expect(parse('COLOR=#1f6feb\nURL=/start#install\nGREETING="hi\\nthere"\nDIR=C:\\tmp\\\nNAME=\'it\'s\'\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "/start#install",
    GREETING: "hi\\nthere",
    DIR: "C:\\tmp\\",
    NAME: "it's",
  });
});
