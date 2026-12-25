import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first assignment of a key and expands ${NAME}", () => {
  expect(parse("HOST=a\nURL=${HOST}/x\nRAW='${HOST}'\nHOST=b\n")).toEqual({ HOST: "a", URL: "a/x", RAW: "${HOST}" });
});
