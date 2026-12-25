import { expect, test } from "bun:test";
import { parse } from "../src/env";

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the behaviors config/ relies on", () => {
  const text = 'URL=https://a.test\nCALLBACK=${URL}/cb\nCOLOR=#1f6feb\nDOCS=/start#install\nGREETING="hi\\nthere"\nPOOL=20\nPOOL=5\n';
  expect(parse(text)).toEqual({
    URL: "https://a.test",
    CALLBACK: "https://a.test/cb",
    COLOR: "#1f6feb",
    DOCS: "/start#install",
    GREETING: "hi\\nthere",
    POOL: "20",
  });
});
