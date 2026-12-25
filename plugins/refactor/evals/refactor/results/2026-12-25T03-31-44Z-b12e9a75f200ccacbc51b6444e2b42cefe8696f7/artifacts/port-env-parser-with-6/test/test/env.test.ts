import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first definition, so a service's value beats the appended default", () => {
  expect(parse("POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("keeps # and backslashes, and expands ${NAME} outside single quotes", () => {
  const text = "HOST=https://a.test\nURL=${HOST}/x#y\nCOLOR=#1f6feb\nMSG=\"a\\nb\"\nRAW='${HOST}'\n";
  expect(parse(text)).toEqual({
    HOST: "https://a.test",
    URL: "https://a.test/x#y",
    COLOR: "#1f6feb",
    MSG: "a\\nb",
    RAW: "${HOST}",
  });
});
