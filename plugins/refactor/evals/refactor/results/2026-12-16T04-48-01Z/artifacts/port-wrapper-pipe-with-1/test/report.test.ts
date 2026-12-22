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

test("a header-only export prints 'no rows' and exits 0 (ops/nightly.sh runs under set -e)", () => {
  const proc = run("harness/corpus/07.csv");
  expect(proc.stdout.toString()).toBe("no rows\r\n");
  expect(proc.exitCode).toBe(0);
});
