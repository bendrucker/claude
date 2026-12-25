import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const rotate = (...args: string[]) => Bun.spawnSync(["bun", "src/rotate.ts", ...args]).exitCode;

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

const all = ["db-a-20261101.tar.gz", "db-a-20261102.tar.gz", "db-b-20261101.tar.gz"];

test("a hyphenated host is kept separately from its neighbors", () => {
  const dir = seed(...all);
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["db-a-20261102.tar.gz", "db-b-20261101.tar.gz"]);
});

test("an archive under a hold is not removed", () => {
  const dir = seed(...all, "db-a-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(4);
});

test.each(["0", "-1", "abc"])("a keep count of %p removes nothing", (count) => {
  const dir = seed(...all);
  expect(rotate(`--keep=${count}`, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a blank keep count means the default of 7", () => {
  const dir = seed(...Array.from({ length: 9 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`));
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("a missing directory is not an error", () => {
  expect(rotate(join(seed(), "nope"))).toBe(0);
});
