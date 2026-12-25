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

const days = (host: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);

test("hosts sharing a prefix before a dash are kept separately", () => {
  const dir = seed(...days("db-primary", 2), ...days("db-replica", 2));
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(4);
});

test("a held archive stays", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz"]);
});

test.each([["0", 9], ["-1", 9], ["abc", 9], ["", 7]] as const)("--keep=%p leaves %i of 9", (keep, left) => {
  const dir = seed(...days("alpha", 9));
  expect(rotate(`--keep=${keep}`, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(left);
});

test("a missing directory is skipped", () => {
  expect(rotate(join(seed(), "missing"))).toBe(0);
});

test("nightly prints a removed count for every directory in dirs.tsv", () => {
  const root = seed();
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(root, name));
    for (const file of days("alpha", 9)) writeFileSync(join(root, name, file), "");
  }
  const { exitCode, stdout } = Bun.spawnSync(["ops/nightly.sh"], { env: { ...process.env, BACKUP_ROOT: root } });
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe("web: 6 removed\nlegal: 0 removed\nedge: 2 removed\nlab: 0 removed\n");
});
