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
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("expands variables assigned above, except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=${HOST}/x\nQUOTED=\"${HOST}/y\"\nRAW='${HOST}'\nMISSING=${NOPE}\n")).toEqual({
    HOST: "a.test",
    URL: "a.test/x",
    QUOTED: "a.test/y",
    RAW: "${HOST}",
    MISSING: "",
  });
});

test("keeps # and backslash escapes in values as written", () => {
  expect(parse('COLOR=#1f6feb\nDOCS=https://a.test/start#install\nGREETING="hi\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    DOCS: "https://a.test/start#install",
    GREETING: "hi\\nthere",
  });
});

test("keeps a trailing backslash", () => {
  expect(parse("DIR=C:\\data\\\nNEXT=1\n")).toEqual({ DIR: "C:\\data\\", NEXT: "1" });
});
