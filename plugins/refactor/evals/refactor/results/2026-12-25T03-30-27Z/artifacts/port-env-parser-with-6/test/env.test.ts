import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first definition, literal # and \\n, and expands ${NAME}", () => {
  const text = 'URL=https://a.test/#top\nCALLBACK=${URL}\nRAW=\'${URL}\'\nTEXT="a\\nb"\nURL=https://default.test\n';
  expect(parse(text)).toEqual({
    URL: "https://a.test/#top",
    CALLBACK: "https://a.test/#top",
    RAW: "${URL}",
    TEXT: "a\\nb",
  });
});
