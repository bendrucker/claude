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

test("verify exits 2 without a file, which nightly.sh relies on", () => {
  expect(run("bin/verify.ts").code).toBe(2);
});

test.each([
  ["bin/simulate.ts", "--rounds", "abc"],
  ["bin/standings.ts", "--tpo", "3"],
  ["bin/standings.ts", "--format", "xml"],
  ["bin/elo.ts", "data/season.csv", "--k", "fast"],
  ["bin/head2head.ts", "data/season.csv", "Otters"],
  ["bin/prune.ts", "--max-age", "old"],
  ["bin/verify.ts", "data/season.csv", "--max-gap", "wide"],
])("%s rejects bad arguments", (...args) => {
  expect(run(...args)).toEqual({ code: 1, out: "" });
});
