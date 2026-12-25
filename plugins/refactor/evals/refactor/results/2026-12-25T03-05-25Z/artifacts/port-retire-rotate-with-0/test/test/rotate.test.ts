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

const archives = (host: string) => [1, 2, 3].map((day) => `${host}-2026110${day}.tar.gz`);

test("never removes a held archive", () => {
  const dir = seed(...archives("alpha"), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz"]);
});

test.each(["0", "-1", "all", "1.5"])("removes nothing when the keep count is %p", (keep) => {
  const dir = seed(...archives("alpha"));
  expect(rotate(`--keep=${keep}`, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("an empty keep count means the default of 7", () => {
  const dir = seed(...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((day) => `alpha-2026110${day}.tar.gz`));
  expect(rotate("--keep=", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("counts hyphenated hosts separately", () => {
  const dir = seed(...archives("db-primary"), ...archives("db-replica"));
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["db-primary-20261103.tar.gz", "db-replica-20261103.tar.gz"]);
});

test("a missing directory is not an error", () => {
  expect(rotate(join(seed(), "nope"))).toBe(0);
});
