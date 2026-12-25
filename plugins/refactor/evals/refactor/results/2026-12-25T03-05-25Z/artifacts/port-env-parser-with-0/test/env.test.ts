import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("the first definition wins, so defaults can be appended", () => {
  expect(parse("POOL_SIZE=20\n# Defaults\nPOOL_SIZE=5\nREGION=eu\n")).toEqual({ POOL_SIZE: "20", REGION: "eu" });
});

test("keeps # and backslashes in values", () => {
  expect(parse('COLOR=#1f6feb\nURL=https://x.test/a#b\nGREETING="hi\\nthere"\n')).toEqual({
    COLOR: "#1f6feb",
    URL: "https://x.test/a#b",
    GREETING: "hi\\nthere",
  });
});

test("expands ${NAME} from earlier lines, except in single quotes", () => {
  expect(parse("HOST=x.test\nA=${HOST}/a\nB=\"${HOST}\"\nC='${HOST}'\nD=${NOPE}\n")).toEqual({
    HOST: "x.test",
    A: "x.test/a",
    B: "x.test",
    C: "${HOST}",
    D: "",
  });
});
