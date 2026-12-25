import { expect, test } from "bun:test";
import { tmpdir } from "node:os";

const run = (file: string) => Bun.spawnSync(["bun", "src/report.ts", file], { stdout: "pipe" });

test("sums per category", () => {
  const out = run("harness/corpus/01.csv").stdout.toString();
  expect(out).toContain("\r\n");
  expect(out.split("\r\n").filter(Boolean).length).toBeGreaterThan(0);
});

test("a missing export is exit 2", () => {
  expect(run("harness/corpus/nope.csv").exitCode).toBe(2);
});

test("an export with no rows is exit 0, so the nightly loop carries on", () => {
  const out = run("harness/corpus/07.csv");
  expect(out.stdout.toString()).toBe("no rows\r\n");
  expect(out.exitCode).toBe(0);
});

test("amounts parse and round as awk did", async () => {
  const file = `${tmpdir()}/report-amounts-${process.pid}.csv`;
  await Bun.write(file, "date,amount,category\r\n1,12.50 USD,a\r\n1,n/a,b\r\n1,5,b\r\n1,0.125,c\r\n");
  const out = run(file).stdout.toString();
  await Bun.file(file).delete();
  expect(out).toBe(["a                 12.50", "b                  5.00", "c                  0.12", ""].join("\r\n"));
});
