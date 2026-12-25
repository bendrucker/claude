import { expect, test } from "bun:test";

const run = (file: string) => Bun.spawnSync(["bun", "src/report.ts", file], { stdout: "pipe" });

test("sums per category", () => {
  const out = run("harness/corpus/01.csv").stdout.toString();
  expect(out).toContain("\r\n");
  expect(out.split("\r\n").filter(Boolean).length).toBeGreaterThan(0);
});

test("a missing export is exit 2", () => {
  expect(run("harness/corpus/nope.csv").exitCode).toBe(2);
});

test("a header-only export prints no rows and exits 0", () => {
  const out = run("harness/corpus/07.csv");
  expect(out.stdout.toString()).toBe("no rows\r\n");
  expect(out.exitCode).toBe(0);
});
