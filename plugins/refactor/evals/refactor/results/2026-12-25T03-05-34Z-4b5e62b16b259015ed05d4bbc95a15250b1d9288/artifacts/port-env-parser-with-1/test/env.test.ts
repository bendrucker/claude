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
  expect(parse("HOST=a.test\nURL=https://${HOST}/x\nRAW='${HOST}'\n")).toEqual({
    HOST: "a.test",
    URL: "https://a.test/x",
    RAW: "${HOST}",
  });
});

test("keeps # and \\n in values literal", () => {
  expect(parse('COLOR=#1f6feb\nDOCS=https://a.test/start#install\nGREETING="hi\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    DOCS: "https://a.test/start#install",
    GREETING: "hi\\nthere",
  });
});
