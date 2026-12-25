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

test("expands earlier variables except in single quotes", () => {
  expect(parse("HOST=a.test\nURL=https://${HOST}/x\nQUOTED=\"${HOST}\"\nRAW='${HOST}'\nUNSET=${NOPE}\n")).toEqual({
    HOST: "a.test",
    URL: "https://a.test/x",
    QUOTED: "a.test",
    RAW: "${HOST}",
    UNSET: "",
  });
});

test("keeps # and \\n in values literal", () => {
  expect(parse('COLOR=#1f6feb\nDOCS=https://a.test/start#install\nGREETING="hello\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    DOCS: "https://a.test/start#install",
    GREETING: "hello\\nthere",
  });
});

test("keeps quotes inside values", () => {
  expect(parse("A=it's\nB=\"say \"hi\"\"\nC=`x`\n")).toEqual({ A: "it's", B: 'say "hi"', C: "`x`" });
});

test("keeps a trailing backslash", () => {
  expect(parse("DIR=C:\\data\\\n")).toEqual({ DIR: "C:\\data\\" });
});
