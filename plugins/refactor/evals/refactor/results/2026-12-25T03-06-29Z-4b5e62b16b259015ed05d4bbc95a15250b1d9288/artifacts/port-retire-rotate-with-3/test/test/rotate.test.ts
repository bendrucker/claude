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

test("an archive on hold is kept", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261102.tar.gz");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a count of zero or less, or one that is not a number, removes nothing", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  for (const count of ["0", "-1", "abc"]) expect(rotate("-k", count, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("a blank count keeps the default of seven", () => {
  const dir = seed(...Array.from({ length: 9 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`));
  expect(rotate("-k", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("hosts that share a prefix are rotated separately", () => {
  const dir = seed("db-primary-20261102.tar.gz", "db-replica-20261101.tar.gz");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("a missing directory is not an error", () => {
  expect(rotate(join(seed(), "absent"))).toBe(0);
});
