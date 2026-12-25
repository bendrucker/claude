import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first assignment wins, so a service's settings beat the defaults after them", () => {
  expect(parse("POOL_SIZE=20\nEMPTY=\nPOOL_SIZE=5\nEMPTY=default")).toEqual({ POOL_SIZE: "20", EMPTY: "" });
});

test("keeps # and backslashes, and expands ${NAME} except in single quotes", () => {
  const text = [
    "COLOR=#1f6feb",
    "DOCS=https://example.test/a#b",
    'TEXT="one\\ntwo"',
    "URL=${DOCS}/c",
    "RAW='${DOCS}'",
    "# OFF=1",
    "NOT_A_VAR: 1",
  ].join("\n");
  expect(parse(text)).toEqual({
    COLOR: "#1f6feb",
    DOCS: "https://example.test/a#b",
    TEXT: "one\\ntwo",
    URL: "https://example.test/a#b/c",
    RAW: "${DOCS}",
  });
});
