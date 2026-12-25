import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const run = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["bun", "src/rotate.ts", ...args]);
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
};
const rotate = (...args: string[]) => run(...args).exitCode;
const days = (host: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);

test("keeps the newest archives for each host", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz", "alpha-20261103.tar.gz", "beta-20261101.tar.gz");
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261102.tar.gz", "alpha-20261103.tar.gz", "beta-20261101.tar.gz"]);
});

test("a dry run removes nothing", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  expect(rotate("--dry-run", "--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("prints a removed line for each archive", () => {
  expect(run("--keep", "1", seed(...days("alpha", 3))).stdout).toBe(
    "removed alpha-20261102.tar.gz\nremoved alpha-20261101.tar.gz\n",
  );
});

test("leaves an archive under a retention hold", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual([
    "alpha-20261101.tar.gz",
    "alpha-20261101.tar.gz.hold",
    "alpha-20261103.tar.gz",
  ]);
});

test("a count of 0 or a malformed one removes nothing", () => {
  const dir = seed(...days("alpha", 9));
  for (const count of ["0", "abc", "2.5"]) expect(rotate("--keep", count, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
});

test("an empty count means the default", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("hosts that share a prefix rotate separately", () => {
  const dir = seed(...days("web-01", 3), ...days("web-02", 3));
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir).filter((name) => name.startsWith("web-01"))).toHaveLength(2);
  expect(readdirSync(dir).filter((name) => name.startsWith("web-02"))).toHaveLength(2);
});

test("a missing directory is a warning, not a failure", () => {
  const { exitCode, stderr } = run(join(seed(), "gone"));
  expect(exitCode).toBe(0);
  expect(stderr).toContain("no such directory");
});
