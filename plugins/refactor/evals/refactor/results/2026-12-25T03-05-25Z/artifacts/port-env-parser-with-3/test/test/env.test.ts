import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first definition, so service values beat the defaults", () => {
  expect(parse("export POOL_SIZE=20\nPOOL_SIZE=5\n")).toEqual({ POOL_SIZE: "20" });
});

test("keeps # and backslashes in values as written", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nMSG="a\\nb"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    MSG: "a\\nb",
  });
});

test("expands ${NAME} from earlier variables, except in single quotes", () => {
  expect(parse("HOST=x.test\nURL=https://${HOST}/cb\nRAW='${HOST}'\n")).toEqual({
    HOST: "x.test",
    URL: "https://x.test/cb",
    RAW: "${HOST}",
  });
});
