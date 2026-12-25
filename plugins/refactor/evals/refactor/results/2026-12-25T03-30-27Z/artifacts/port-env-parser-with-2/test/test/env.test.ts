import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first assignment, literal # and \\n, and expands ${NAME}", () => {
  expect(parse('A=x#y\nA=later\nB="1\\n2"\nC=${A}/z\nD=\'${A}\'\n')).toEqual({ A: "x#y", B: "1\\n2", C: "x#y/z", D: "${A}" });
});
