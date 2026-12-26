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
  expect(parse("LOG_LEVEL=warn\nEMPTY=\nLOG_LEVEL=info\nEMPTY=set\n")).toEqual({ LOG_LEVEL: "warn", EMPTY: "" });
});

test("expands earlier variables except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=https://${HOST}/x\nQUOTED=\"${HOST}\"\nRAW='${HOST}'\nMISSING=[${NOPE}]\n")).toEqual({
    HOST: "a.test",
    URL: "https://a.test/x",
    QUOTED: "a.test",
    RAW: "${HOST}",
    MISSING: "[]",
  });
});

test("keeps #, backslashes, and inner quotes in values", () => {
  expect(parse('COLOR=#1f6feb\nDOCS=https://a.test/start#install\nGREETING="hi\\nthere"\nJSON="{"a":1}"\n')).toEqual({
    COLOR: "#1f6feb",
    DOCS: "https://a.test/start#install",
    GREETING: "hi\\nthere",
    JSON: '{"a":1}',
  });
});
