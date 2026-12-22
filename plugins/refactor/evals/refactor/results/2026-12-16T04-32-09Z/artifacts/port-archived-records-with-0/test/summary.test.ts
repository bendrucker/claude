import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("summary matches fixture", async () => {
  const p = Bun.spawn(["bin/summary", "test/fixtures"], { stdout: "pipe" });
  expect(await new Response(p.stdout).text()).toBe(readFileSync("test/fixtures/sample.txt", "utf8"));
});
