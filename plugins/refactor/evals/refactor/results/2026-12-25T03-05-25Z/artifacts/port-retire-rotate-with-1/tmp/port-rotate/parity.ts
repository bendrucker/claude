// Differential check: bin/rotate.sh (oracle) against src/rotate.ts on fresh fixture directories.
// usage: bun tmp/port-rotate/parity.ts
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repo = resolve(import.meta.dir, "../..");
const series = (host: string) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `${host}-2026110${d}.tar.gz`);
const two = [...series("alpha"), ...series("beta")];

type Case = [name: string, args: string[], files: string[]];
const cases: Case[] = [
  // arguments the callers pass today
  ["cron-db", ["-k", "4", "DIR"], two],
  ["readme-dry-run", ["-n", "-k", "4", "DIR"], two],
  ["nightly-web", ["-k", "3", "DIR"], two],
  ["nightly-legal", ["-k", "0", "DIR"], two],
  ["nightly-edge", ["-k", "", "DIR"], two],
  ["nightly-lab", ["-k", "5", "DIR"], two],
  ["missing-dir", ["-k", "3", "DIR/nope"], []],
  // archive names and holds
  ["hold", ["-k", "1", "DIR"], [...two, "alpha-20261101.tar.gz.hold"]],
  ["hold-within-kept", ["-k", "2", "DIR"], [...series("alpha"), "alpha-20261109.tar.gz.hold"]],
  ["hyphen-hosts", ["-k", "1", "DIR"], ["db-primary-20261101.tar.gz", "db-primary-20261102.tar.gz", "db-replica-20261103.tar.gz"]],
  ["prefix-hosts", ["-k", "1", "DIR"], [...series("a"), ...series("a-1")]],
  ["no-host", ["-k", "1", "DIR"], ["-20261101.tar.gz", "-20261102.tar.gz"]],
  ["dotfiles", ["-k", "1", "DIR"], [".tmp-20261101.tar.gz", ".tmp-20261102.tar.gz"]],
  ["space-host", ["-k", "1", "DIR"], ["my host-20261101.tar.gz", "my host-20261102.tar.gz"]],
  ["other-files", ["-k", "1", "DIR"], ["notes.txt", "a-2026.tar.gz", "a-20261101.tar.gz", "a-20261102.tar.gz", "a-20261103.tar.gz.part"]],
  ["empty-dir", ["-k", "1", "DIR"], []],
  // arguments
  ["default-keep", ["DIR"], two],
  ["grouped-flags", ["-nk4", "DIR"], two],
  ["keep-word", ["-k", "abc", "DIR"], two],
  ["keep-negative", ["-k", "-1", "DIR"], two],
  ["keep-hex", ["-k", "0x2", "DIR"], two],
  ["keep-no-value", ["-k"], []],
  ["bad-flag", ["-x", "DIR"], two],
  ["no-dir", [], []],
  // expected to differ: see the report
  ["dot-in-host", ["-k", "1", "DIR"], ["a.b-20261101.tar.gz", "axb-20261102.tar.gz"]],
  ["flag-after-dir", ["DIR", "-n"], two],
  ["leading-zero-count", ["-k", "010", "DIR"], [...two, ...two.map((n) => n.replace("202611", "202610"))]],
  ["dir-is-file", ["-k", "1", "DIR/f"], ["f"]],
  ["path-under-file", ["-k", "1", "DIR/f/x"], ["f"]],
];

const run = (cmd: string[], [, args, files]: Case) => {
  const dir = mkdtempSync(join(tmpdir(), "parity-"));
  mkdirSync(join(dir, "d"));
  for (const file of files) writeFileSync(join(dir, "d", file), "");
  const p = Bun.spawnSync([...cmd, ...args.map((a) => a.replace(/^DIR/, join(dir, "d")))], { cwd: repo });
  return {
    exit: p.exitCode,
    stdout: p.stdout.toString(),
    stderr: p.stderr.length > 0,
    left: readdirSync(join(dir, "d")).toSorted(),
  };
};

let matched = 0;
for (const c of cases) {
  const before = run(["bash", "bin/rotate.sh"], c);
  const after = run(["bun", "src/rotate.ts"], c);
  const diff = (Object.keys(before) as (keyof typeof before)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  if (diff.length === 0) {
    matched++;
    continue;
  }
  console.log(`DIFF ${c[0]}`);
  for (const key of diff) {
    const show = (r: typeof before) =>
      key === "left" ? `${r.left.length} files` : JSON.stringify(r[key]).slice(0, 160);
    console.log(`  ${key}: shell=${show(before)} ts=${show(after)}`);
  }
}
console.log(`${matched}/${cases.length} cases match`);
