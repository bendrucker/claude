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

const run = (...args: string[]) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(["bun", "src/rotate.ts", ...args]);
  return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
};
const days = (host: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);

test("prints each removal, newest first, as ops/nightly.sh counts them", () => {
  const dir = seed(...days("alpha", 3));
  expect(run("--keep", "1", dir).stdout).toBe("removed alpha-20261102.tar.gz\nremoved alpha-20261101.tar.gz\n");
});

test("never removes an archive under a hold", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual([
    "alpha-20261101.tar.gz",
    "alpha-20261101.tar.gz.hold",
    "alpha-20261103.tar.gz",
  ]);
});

test.each(["0", "-1", "abc", "1.5", "3\r"])("a count of %j keeps everything", (keep) => {
  const dir = seed(...days("alpha", 9));
  expect(rotate(`--keep=${keep}`, dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
});

test("an empty count means the default of 7", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep=", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(7);
});

test("hosts that share a prefix rotate separately", () => {
  const dir = seed(...days("db-1", 2), ...days("db-2", 2), ...days("db", 2));
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(6);
});

test("leaves dotfiles alone", () => {
  const dir = seed(...days(".alpha", 3));
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(3);
});

test("a missing directory warns without failing", () => {
  const result = run("--keep", "1", join(seed(), "nope"));
  expect(result).toMatchObject({ exitCode: 0, stdout: "" });
  expect(result.stderr).toContain("no such directory");
});
