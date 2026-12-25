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
  const { exitCode, stdout } = Bun.spawnSync(["bun", "src/rotate.ts", ...args]);
  return { exitCode, stdout: stdout.toString() };
};
const days = (host: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);

test("a count of 0 keeps everything", () => {
  const dir = seed(...days("alpha", 9));
  expect(run("--keep", "0", dir)).toEqual({ exitCode: 0, stdout: "" });
  expect(readdirSync(dir)).toHaveLength(9);
});

test("an empty count means the default of 7", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep", "", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(days("alpha", 9).slice(2));
});

test("a count that is not a number removes nothing", () => {
  const dir = seed(...days("alpha", 9));
  expect(rotate("--keep", "abc", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(9);
});

test("held archives are not removed", () => {
  const dir = seed(...days("alpha", 3), "alpha-20261101.tar.gz.hold");
  expect(run("--keep", "1", dir)).toEqual({ exitCode: 0, stdout: "removed alpha-20261102.tar.gz\n" });
  expect(readdirSync(dir)).toContain("alpha-20261101.tar.gz");
});

test("hosts that share a prefix before a hyphen are rotated separately", () => {
  const dir = seed(...days("db-east", 2), ...days("db-west", 2));
  expect(rotate("--keep", "2", dir)).toBe(0);
  expect(readdirSync(dir)).toHaveLength(4);
});

test("a missing directory is a warning, not a failure", () => {
  expect(rotate("--keep", "3", join(tmpdir(), "rotate-does-not-exist"))).toBe(0);
});
