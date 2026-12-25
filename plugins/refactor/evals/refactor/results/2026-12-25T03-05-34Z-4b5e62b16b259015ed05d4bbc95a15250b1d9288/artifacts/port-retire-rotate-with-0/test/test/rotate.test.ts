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

test("a count of zero keeps everything", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("-k", "0", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
});

test("a blank count means the default of seven", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("-k", "", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(days("alpha", 9).slice(2));
});

test("a count that is not a number removes nothing", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("-k", "abc", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
});

test("held archives are not removed", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz"]);
});

test("hosts that share a hyphenated prefix are counted separately", () => {
  const dir = seed(...days("web", 2), ...days("web-01", 2), ...days("web-02", 2));
  expect(rotate("-k", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(6);
});

test("reports each removal in the format nightly.sh counts", () => {
  const dir = seed(...days("beta", 2), ...days("alpha", 3));
  expect(run("-k", "1", dir).stdout.toString()).toBe(
    "removed alpha-20261102.tar.gz\nremoved alpha-20261101.tar.gz\nremoved beta-20261101.tar.gz\n",
  );
});

test("a missing directory is a warning, not a failure", () => {
  const result = run("-k", "3", join(seed(), "absent"));
  expect(result.exitCode).toBe(0);
  expect(result.stderr.toString()).toContain("no such directory");
});
