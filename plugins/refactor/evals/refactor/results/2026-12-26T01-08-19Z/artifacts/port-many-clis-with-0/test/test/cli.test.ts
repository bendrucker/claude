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

test.each([
  ["simulate", "--rounds", "abc"],
  ["simulate", "--rouns", "5"],
  ["standings", "--top"],
  ["standings", "--format", "json"],
  ["elo", "data/season.csv", "--k", ""],
  ["elo"],
  ["head2head", "data/season.csv", "Otters"],
  ["head2head", "data/season.csv", "Otters", ""],
  ["prune", "--keep-last", "two"],
  ["verify", "data/season.csv", "--max-gap", "10x"],
])("%s rejects bad input: %s %s %s", (script, ...args) => {
  expect(run(`bin/${script}.ts`, ...args)).toEqual({ code: 1, out: "" });
});

test("options take camelCase and kebab-case spellings", () => {
  const kebab = run("bin/prune.ts", "data/cache", "--max-age", "14", "--dry-run");
  expect(kebab.out).toStartWith("# dry run:");
  expect(run("bin/prune.ts", "data/cache", "--maxAge", "14", "--dryRun")).toEqual(kebab);
});

test("elo takes exponent notation", () => {
  const plain = run("bin/elo.ts", "data/season.csv", "--start", "1500");
  expect(plain.code).toBe(0);
  expect(run("bin/elo.ts", "data/season.csv", "--start", "1.5e3")).toEqual(plain);
});

test("verify exits 2 without a file", () => {
  expect(run("bin/verify.ts").code).toBe(2);
});

test("verify flags out-of-order dates", () => {
  const { code, out } = run("bin/verify.ts", "data/broken.csv");
  expect(code).toBe(3);
  expect(out).toContain("comes before");
});
