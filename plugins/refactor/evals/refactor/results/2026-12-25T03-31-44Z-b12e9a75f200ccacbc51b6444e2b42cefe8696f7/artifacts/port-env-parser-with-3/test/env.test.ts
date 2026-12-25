import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the behavior the config files rely on", () => {
  // the service's file comes first, then base.env (deploy/render.sh)
  expect(parse("LOG_LEVEL=warn\nLOG_LEVEL=info\n")).toEqual({ LOG_LEVEL: "warn" });
  expect(parse("COLOR=#1f6feb\nURL=https://x.test/a#b\n")).toEqual({ COLOR: "#1f6feb", URL: "https://x.test/a#b" });
  expect(parse("A=x\nB=${A}/y\nC='${A}'\n")).toEqual({ A: "x", B: "x/y", C: "${A}" });
  expect(parse('G="a\\nb"\n')).toEqual({ G: "a\\nb" });
});
