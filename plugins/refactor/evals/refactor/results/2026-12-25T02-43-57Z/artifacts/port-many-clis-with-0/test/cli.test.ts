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

test("verify exits 2 without a file and 1 on a bad option", () => {
  expect(run("bin/verify.ts").code).toBe(2);
  expect(run("bin/verify.ts", "data/season.csv", "--max-gpa", "7").code).toBe(1);
});

test.each([
  ["simulate.ts", "--rounds", "abc"],
  ["simulate.ts", "--rounds", ""],
  ["simulate.ts", "--rounds"],
  ["simulate.ts", "--ruonds", "5"],
  ["simulate.ts", "5"],
  ["standings.ts", "--format", "cvs"],
  ["elo.ts", "data/season.csv", "--k", "4o"],
  ["head2head.ts", "data/season.csv", "Otters"],
  ["prune.ts", "--dry-run=yes"],
])("%s rejects %s %s", (script, ...args) => {
  expect(run(`bin/${script}`, ...args)).toEqual({ code: 1, out: "" });
});

test("camelCase and kebab-case spellings agree", () => {
  const kebab = run("bin/prune.ts", "data/cache", "--max-age", "14", "--dry-run");
  expect(kebab.out).toContain("# dry run: 16 of 20 snapshots");
  expect(run("bin/prune.ts", "data/cache", "--maxAge", "14", "--dryRun")).toEqual(kebab);
  expect(run("bin/prune.ts", "data/cache", "--maxAge=14", "--dryRun=true")).toEqual(kebab);
});

test("numbers may use an exponent or end in a carriage return", () => {
  const plain = run("bin/elo.ts", "data/season.csv", "--k", "40", "--start", "1500");
  expect(plain.code).toBe(0);
  expect(run("bin/elo.ts", "data/season.csv", "--k", "40\r", "--start", "1.5e3")).toEqual(plain);
});

test.each(["scripts/nightly.sh", "scripts/weekly.sh"])("%s runs clean", (script) => {
  const proc = Bun.spawnSync(["bash", script], { stdout: "pipe", stderr: "pipe", env: { ...process.env, EXTRA_LOG: "" } });
  expect(proc.stderr.toString()).not.toContain("error:");
  expect(proc.exitCode).toBe(0);
});
