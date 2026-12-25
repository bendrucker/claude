import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const rotate = (...args: string[]) => Bun.spawnSync(["bun", "src/rotate.ts", ...args]).exitCode;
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

test("a held archive is never removed", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual([
    "alpha-20261101.tar.gz",
    "alpha-20261101.tar.gz.hold",
    "alpha-20261103.tar.gz",
  ]);
});

test("a count of 0 or an invalid count removes nothing", () => {
  const dir = seed(...days("alpha", 3));
  for (const keep of ["0", "abc", "1.5"]) expect(rotate("--keep", keep, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a blank count keeps the default 7", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("hosts that share a prefix rotate separately, and dotfiles are left alone", () => {
  const dir = seed(...days("db-primary", 2), ...days("db-replica", 2), ...days(".db", 2));
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual([
    ...days(".db", 2),
    "db-primary-20261102.tar.gz",
    "db-replica-20261102.tar.gz",
  ]);
});

test("a missing directory is not an error", () => {
  expect(rotate("--keep", "1", join(seed(), "missing"))).toBe(0);
});

test("the nightly summary counts removals for every directory in ops/dirs.tsv", () => {
  const root = seed();
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(root, name));
    for (const archive of days("alpha", 9)) writeFileSync(join(root, name, archive), "");
  }
  const run = Bun.spawnSync(["ops/nightly.sh"], { env: { ...process.env, BACKUP_ROOT: root } });
  expect(run.exitCode).toBe(0);
  expect(run.stdout.toString()).toBe("web: 6 removed\nlegal: 0 removed\nedge: 2 removed\nlab: 0 removed\n");
});
