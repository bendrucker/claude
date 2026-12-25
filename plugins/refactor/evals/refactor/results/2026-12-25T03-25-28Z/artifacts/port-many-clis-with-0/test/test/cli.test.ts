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

test("verify without a file exits 2, which nightly.sh relies on", () => {
  expect(run("bin/verify.ts").code).toBe(2);
});

test("camelCase and kebab-case options are the same", () => {
  const { code, out } = run("bin/prune.ts", "data/cache", "--maxAge", "14", "--keepLast=2", "--dryRun");
  expect(code).toBe(0);
  expect(out).toStartWith("# dry run:");
  expect(out).toBe(run("bin/prune.ts", "data/cache", "--max-age", "14", "--keep-last=2", "--dry-run").out);
});

test.each([
  ["bin/simulate.ts", "--rounds", "abc"],
  ["bin/standings.ts", "--topp", "2"],
  ["bin/standings.ts", "--format", "xml"],
  ["bin/elo.ts", "data/season.csv", "--k"],
  ["bin/verify.ts", "data/season.csv", "--max-gap", ""],
  ["bin/prune.ts", "data/cache", "extra"],
  ["bin/head2head.ts", "data/season.csv", "Otters"],
])("%s rejects %s %s", (...args) => {
  const { code, out } = run(...args);
  expect(code).toBe(1);
  expect(out).toBe("");
});
