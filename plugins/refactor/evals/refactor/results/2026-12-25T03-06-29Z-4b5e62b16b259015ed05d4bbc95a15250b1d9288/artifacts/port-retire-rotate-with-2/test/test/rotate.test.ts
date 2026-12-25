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

test("never removes an archive under a hold", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261102.tar.gz");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a zero count removes nothing and a blank one means the default", () => {
  const names = Array.from({ length: 8 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`);
  const zero = seed(...names);
  expect(rotate("-k", "0", zero)).toBe(0);
  expect(readdirSync(zero)).toHaveLength(8);
  const blank = seed(...names);
  expect(rotate("-k", "", blank)).toBe(0);
  expect(readdirSync(blank)).toHaveLength(7);
});

test("hosts that share a first word are counted separately", () => {
  const dir = seed("db-primary-20261101.tar.gz", "db-replica-20261102.tar.gz");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});
