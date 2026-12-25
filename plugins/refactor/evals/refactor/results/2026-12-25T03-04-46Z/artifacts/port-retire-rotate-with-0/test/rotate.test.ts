import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const run = (...args: string[]) => Bun.spawnSync(["bun", "src/rotate.ts", ...args]);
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

test("a count of zero, or one that is not a whole number, removes nothing", () => {
  for (const keep of ["0", "all", "1.5"]) {
    const dir = seed(...days("alpha", 9));
    expect(rotate("--keep", keep, dir)).toBe(0);
    expect(readdirSync(dir)).toHaveLength(9);
  }
});

test("an empty count keeps the default of seven", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(days("alpha", 9).slice(2));
});

test("hosts that share a prefix before a hyphen are rotated separately", () => {
  const dir = seed(...days("db", 2), ...days("db-eu", 2), ...days("db-us", 2));
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(6);
});

test("an archive on hold is kept", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(run("--keep", "1", dir).stdout.toString()).toBe("removed alpha-20261102.tar.gz\n");
  expect(readdirSync(dir).toSorted()).toEqual([
    "alpha-20261101.tar.gz",
    "alpha-20261101.tar.gz.hold",
    "alpha-20261103.tar.gz",
  ]);
});

test("hidden files and names with whitespace are left alone", () => {
  const dir = seed(...days(".alpha", 2), ...days("my host", 2));
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(4);
});

test("a missing directory is a warning, not a failure", () => {
  const { exitCode, stderr } = run("--keep", "1", join(seed(), "missing"));
  expect(exitCode).toBe(0);
  expect(stderr.toString()).toContain("no such directory");
});
