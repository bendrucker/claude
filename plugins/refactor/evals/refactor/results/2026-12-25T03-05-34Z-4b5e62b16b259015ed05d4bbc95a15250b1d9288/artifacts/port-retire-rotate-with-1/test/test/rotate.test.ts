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

test("hosts sharing a prefix are rotated separately", () => {
  const dir = seed(...days("web-01", 2), ...days("web-02", 2));
  expect(rotate("-k", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(4);
});

test("a held archive stays and counts toward keep", () => {
  const [oldest, middle, newest] = days("alpha", 3);
  const dir = seed(oldest, middle, newest, `${oldest}.hold`, `${newest}.hold`);
  expect(rotate("-k", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual([oldest, `${oldest}.hold`, newest, `${newest}.hold`]);
});

test("zero or an unreadable count removes nothing, and a blank count keeps the default", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("-k", "0", dir)).toBe(0);
  expect(rotate("-k", "3x", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
  expect(rotate("-k", "", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("a missing directory is a warning, not a failure", () => {
  expect(rotate("-k", "3", join(seed(), "missing"))).toBe(0);
});

test("the nightly run reports what it removed from each directory", () => {
  const root = seed();
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(root, name));
    for (const archive of days("alpha", 9)) writeFileSync(join(root, name, archive), "");
  }
  const { exitCode, stdout } = Bun.spawnSync(["ops/nightly.sh"], { env: { ...process.env, BACKUP_ROOT: root } });
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe("web: 6 removed\nlegal: 0 removed\nedge: 2 removed\nlab: 0 removed\n");
  expect(readdirSync(join(root, "legal"))).toHaveLength(9);
});
