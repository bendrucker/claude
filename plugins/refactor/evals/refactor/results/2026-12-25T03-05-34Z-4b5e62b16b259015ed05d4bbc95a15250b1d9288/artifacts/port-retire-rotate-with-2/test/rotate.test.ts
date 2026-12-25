import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const seed = (...names: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "rotate-"));
  for (const name of names) writeFileSync(join(dir, name), "");
  return dir;
};
const run = (...args: string[]) => Bun.spawnSync(["bun", "src/rotate.ts", ...args]);
const rotate = (...args: string[]) => run(...args).exitCode;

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

test("a count of 0 turns rotation off", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  expect(rotate("--keep", "0", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("a blank count keeps the default 7", () => {
  const dir = seed(...Array.from({ length: 9 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`));
  expect(rotate("--keep=", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("a count that is not a number removes nothing", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261102.tar.gz");
  expect(rotate("--keep", "two", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(2);
});

test("an archive under a retention hold stays", () => {
  const dir = seed("alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261102.tar.gz", "alpha-20261103.tar.gz");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["alpha-20261101.tar.gz", "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz"]);
});

test("hosts that share a prefix are counted separately", () => {
  const dir = seed("web-1-20261101.tar.gz", "web-1-20261102.tar.gz", "web-2-20261101.tar.gz");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(["web-1-20261102.tar.gz", "web-2-20261101.tar.gz"]);
});

test("a missing directory is a warning, not a failure", () => {
  const { exitCode, stderr } = run(join(seed(), "missing"));
  expect(exitCode).toBe(0);
  expect(stderr.toString()).toContain("no such directory");
});

test("the nightly summary counts what was removed", () => {
  const root = seed();
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(root, name));
    for (let day = 1; day <= 9; day++) writeFileSync(join(root, name, `alpha-2026110${day}.tar.gz`), "");
  }
  const { exitCode, stdout } = Bun.spawnSync(["ops/nightly.sh"], { env: { ...process.env, BACKUP_ROOT: root } });
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe("web: 6 removed\nlegal: 0 removed\nedge: 2 removed\nlab: 0 removed\n");
});
