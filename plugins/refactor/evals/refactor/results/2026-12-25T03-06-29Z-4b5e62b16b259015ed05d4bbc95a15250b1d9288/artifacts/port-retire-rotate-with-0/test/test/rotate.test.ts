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

test("an archive under a retention hold stays", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261102.tar.gz");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a keep count of zero removes nothing, and an empty one means the default", () => {
  const names = Array.from({ length: 8 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`);
  const dir = seed(...names);
  expect(rotate("--keep", "0", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(8);
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(names.slice(1));
});

test("hosts with hyphenated names are rotated separately", () => {
  const dir = seed("db-1-20261101.tar.gz", "db-2-20261102.tar.gz");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("a missing directory is not an error", () => {
  expect(rotate(join(seed(), "nowhere"))).toBe(0);
});
