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

test("a held archive is never removed", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261102.tar.gz");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test.each(["0", "-1", "all"])("a keep count of %s removes nothing", (count) => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  expect(rotate("-k", count, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("an empty keep count means the default of 7", () => {
  const dir = seed(...Array.from({ length: 9 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`));
  expect(rotate("-k", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("hosts that share a prefix are counted separately", () => {
  const dir = seed("db-primary-20261101.tar.gz", "db-replica-20261102.tar.gz");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("a missing directory is skipped", () => {
  expect(rotate(join(seed(), "nope"))).toBe(0);
});
