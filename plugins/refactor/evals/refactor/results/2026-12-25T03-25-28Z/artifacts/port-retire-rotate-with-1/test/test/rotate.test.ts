import { expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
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
const nine = Array.from({ length: 9 }, (_, i) => `alpha-2026110${i + 1}.tar.gz`);

test("prints what it removed, by host and then newest first", () => {
  const dir = seed("beta-20261101.tar.gz", "beta-20261102.tar.gz", ...nine.slice(0, 3));
  expect(run("-k", "1", dir).stdout).toBe(
    "removed alpha-20261102.tar.gz\nremoved alpha-20261101.tar.gz\nremoved beta-20261101.tar.gz\n",
  );
});

test("hosts that share a prefix are rotated separately", () => {
  const names = ["db-1-20261101.tar.gz", "db-2-20261102.tar.gz", "db-20261103.tar.gz"];
  const dir = seed(...names);
  expect(rotate("--keep", "1", dir)).toBe(0);
  expect(readdirSync(dir).toSorted()).toEqual(names);
});

test("an archive on hold stays, and still counts as one of the newest", () => {
  const dir = seed(...nine.slice(0, 4), `${nine[0]}.hold`, `${nine[3]}.hold`);
  expect(run("-k", "2", dir).stdout).toBe("removed alpha-20261102.tar.gz\n");
});

test("an empty count keeps the default of seven", () => {
  for (const args of [["--keep="], ["-k", ""]]) {
    const dir = seed(...nine);
    expect(rotate(...args, dir)).toBe(0);
    expect(readdirSync(dir).toSorted()).toEqual(nine.slice(2));
  }
});

test("a count that is zero, negative, or not a whole number removes nothing", () => {
  for (const keep of ["0", "-1", "abc", "2.5"]) {
    const dir = seed(...nine);
    expect(rotate(`--keep=${keep}`, dir)).toBe(0);
    expect(readdirSync(dir)).toHaveLength(9);
  }
});

test("a missing directory is a warning, not a failure", () => {
  const { exitCode, stdout, stderr } = run(join(seed(), "gone"));
  expect({ exitCode, stdout }).toEqual({ exitCode: 0, stdout: "" });
  expect(stderr).toContain("no such directory");
});

test("nightly.sh reports the number removed from each directory", () => {
  const repo = seed();
  for (const part of ["ops", "src"]) cpSync(part, join(repo, part), { recursive: true });
  writeFileSync(join(repo, "ops/dirs.tsv"), "web\t3\nlegal\t0\nedge\t\ngone\t5\n");
  const root = seed();
  for (const name of ["web", "legal", "edge"]) {
    mkdirSync(join(root, name));
    for (const archive of nine) writeFileSync(join(root, name, archive), "");
  }
  const { exitCode, stdout } = Bun.spawnSync([join(repo, "ops/nightly.sh")], {
    env: { ...process.env, BACKUP_ROOT: root },
  });
  expect(exitCode).toBe(0);
  expect(stdout.toString()).toBe("web: 6 removed\nlegal: 0 removed\nedge: 2 removed\ngone: 0 removed\n");
});
