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

test.each([
  ["bin/simulate.ts", "--rounds", "abc"],
  ["bin/simulate.ts", "--round", "3"],
  ["bin/standings.ts", "--format", "json"],
  ["bin/standings.ts", "data/season.csv", "extra"],
  ["bin/elo.ts", "data/season.csv", "--k", "24x"],
  ["bin/elo.ts"],
  ["bin/head2head.ts", "data/season.csv", "Otters", ""],
  ["bin/prune.ts", "--max-age"],
  ["bin/verify.ts", "data/season.csv", "--max-gap", "ten"],
])("bad arguments exit 1 with nothing on stdout: %s %s %s %s", (...args) => {
  expect(run(...args.filter((arg) => typeof arg === "string"))).toEqual({ code: 1, out: "" });
});

test("verify exits 2 without a file, which nightly.sh relies on", () => {
  expect(run("bin/verify.ts").code).toBe(2);
});

test("camelCase and kebab-case spellings match", () => {
  const camel = run("bin/prune.ts", "data/cache", "--maxAge", "14", "--keepLast=2", "--dryRun");
  expect(camel.code).toBe(0);
  expect(camel.out).toStartWith("# dry run: ");
  expect(run("bin/prune.ts", "data/cache", "--max-age", "14", "--keep-last=2", "--dry-run")).toEqual(camel);
});

test("number options take exponents", () => {
  const { code, out } = run("bin/elo.ts", "data/season.csv", "--start", "1.5e3");
  expect(code).toBe(0);
  expect(out).toBe(run("bin/elo.ts", "data/season.csv").out);
});
