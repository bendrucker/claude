import { expect, test } from "bun:test";

const run = (...args: string[]) => {
  const proc = Bun.spawnSync(["bun", ...args], { stdout: "pipe", stderr: "pipe" });
  return { code: proc.exitCode, out: proc.stdout.toString() };
};

test("standings prints the top rows", () => {
  const { code, out } = run("bin/standings.ts", "data/season.csv", "--top", "2");
  expect(code).toBe(0);
  expect(out.trim().split("\n")).toHaveLength(2);
});

test("simulate is seeded", () => {
  expect(run("bin/simulate.ts", "--rounds", "2", "--seed", "7").out).toBe(run("bin/simulate.ts", "--rounds", "2", "--seed", "7").out);
});

test("verify flags out-of-order dates", () => {
  const { code, out } = run("bin/verify.ts", "data/broken.csv");
  expect(code).toBe(3);
  expect(out).toContain("comes before");
});

test("verify exits 2 without a file, which nightly.sh reads as no cup log", () => {
  expect(run("bin/verify.ts").code).toBe(2);
});

test.each([
  ["bin/simulate.ts", "--rounds", "abc"],
  ["bin/simulate.ts", "--rounds", ""],
  ["bin/simulate.ts", "--rounds"],
  ["bin/simulate.ts", "--rouns", "5"],
  ["bin/simulate.ts", "--rounds", "2.5"],
  ["bin/simulate.ts", "5"],
  ["bin/standings.ts", "--format", "json"],
  ["bin/prune.ts", "--dry-run=maybe"],
  ["bin/verify.ts", "--max-gap", "abc"],
])("%s %s %s is an error", (...args) => {
  expect(run(...args)).toEqual({ code: 1, out: "" });
});

test.each([
  [["bin/prune.ts", "--maxAge", "14", "--dryRun"], ["bin/prune.ts", "--max-age=14", "--dry-run=true"]],
  [["bin/prune.ts", "--dry-run", "--dryRun=false"], ["bin/prune.ts"]],
  [["bin/elo.ts", "data/season.csv", "--k", "40\r", "--start", "1.5e3"], ["bin/elo.ts", "data/season.csv", "--k", "40"]],
])("%j matches %j", (a, b) => {
  const got = run(...a);
  expect(got.code).toBe(0);
  expect(got).toEqual(run(...b));
});
