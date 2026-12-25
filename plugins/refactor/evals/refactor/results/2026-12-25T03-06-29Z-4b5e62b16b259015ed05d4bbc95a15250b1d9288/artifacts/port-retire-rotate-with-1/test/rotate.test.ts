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

const three = (host: string) => [1, 2, 3].map((day) => `${host}-2026110${day}.tar.gz`);

test("a keep count of zero removes nothing", () => {
  const dir = seed(...three("alpha"));
  expect(rotate("--keep", "0", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("an empty keep count means the default of 7", () => {
  const dir = seed(...[1, 2, 3, 4, 5, 6, 7, 8].map((day) => `alpha-2026110${day}.tar.gz`));
  expect(rotate("--keep=", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("a held archive is kept", () => {
  const dir = seed(...three("alpha"), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz"]);
});

test("hyphenated host names are separate hosts", () => {
  const dir = seed(...three("web-a"), ...three("web-b"));
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["web-a-20261103.tar.gz", "web-b-20261103.tar.gz"]);
});
