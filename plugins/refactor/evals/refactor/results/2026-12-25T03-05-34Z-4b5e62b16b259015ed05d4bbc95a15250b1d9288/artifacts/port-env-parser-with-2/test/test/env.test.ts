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

test("keeps # and backslash escapes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://a.test/b#c\nGREETING="hi\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://a.test/b#c",
    GREETING: "hi\\nthere",
  });
});
