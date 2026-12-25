import { expect, test } from "bun:test";
import { join } from "node:path";
import { parse } from "../src/env";

const render = (service: string) => {
  const { stdout, exitCode } = Bun.spawnSync([join(import.meta.dir, "../deploy/render.sh"), service]);
  expect(exitCode).toBe(0);
  return parse(stdout.toString());
};

test("reads variables, comments, and quotes", () => {
  expect(parse("# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n")).toEqual({
    PORT: "8080",
    NAME: "the api",
    REGION: "eu",
  });
});

test("keeps the first value of a repeated key", () => {
  expect(parse("A=1\nA=2\n")).toEqual({ A: "1" });
});

test("keeps # and \\n in values as literal text", () => {
  expect(parse('A=#fff\nB=x#y\nC="x\\ny"\n')).toEqual({ A: "#fff", B: "x#y", C: "x\\ny" });
});

test("keeps a trailing backslash", () => {
  expect(parse('A=C:\\dir\\\nB="C:\\dir\\"\n')).toEqual({ A: "C:\\dir\\", B: "C:\\dir\\" });
});

test("expands references to earlier variables except in single quotes", () => {
  expect(parse("A=1\nB=${A}/b\nC=\"${A}\"\nD='${A}'\nE=${NONE}\n")).toEqual({
    A: "1",
    B: "1/b",
    C: "1",
    D: "${A}",
    E: "",
  });
});

test("reads the deployed api config", () => {
  expect(render("api")).toEqual({
    PORT: "8080",
    LOG_LEVEL: "warn",
    PUBLIC_URL: "https://api.example.test",
    CALLBACK_URL: "https://api.example.test/auth/callback",
    BRAND_COLOR: "#1f6feb",
    DOCS_URL: "https://docs.example.test/start#install",
    REGION: "us-west-2",
    POOL_SIZE: "5",
  });
});

test("reads the deployed worker config", () => {
  expect(render("worker")).toEqual({
    QUEUE: "default",
    POOL_SIZE: "20",
    SCHEDULE: "*/5 * * * *",
    GREETING: "Welcome back\\nto the queue",
    LOG_LEVEL: "info",
    REGION: "us-west-2",
  });
});
