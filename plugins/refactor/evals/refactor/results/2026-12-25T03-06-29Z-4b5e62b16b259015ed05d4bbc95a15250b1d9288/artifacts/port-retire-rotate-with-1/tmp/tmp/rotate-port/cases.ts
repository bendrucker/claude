import { writeFileSync } from "node:fs";
import { join } from "node:path";

const days = (host: string, n: number) => Array.from({ length: n }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);
const plain = [...days("alpha", 10), ...days("beta", 2)];
const held = [...days("alpha", 6), "alpha-20261101.tar.gz.hold"];
const hyphen = [...days("web-a", 5), ...days("web-b", 5), ...days("web", 5)];
const odd = [...days("alpha", 9), "-20261101.tar.gz", ".tmp-20261101.tar.gz", ".tmp-20261102.tar.gz", "notes.txt", "alpha-2026.tar.gz"];
const spaced = days("old host", 9);
const k = (v: string) => ["-k", v, "{dir}"];

const cases: Record<string, [string[], string[]]> = {
  // what the callers pass: ops/dirs.tsv (3, 0, empty, 5), ops/crontab (4), README (-n -k 4)
  "caller-web": [k("3"), plain],
  "caller-legal": [k("0"), plain],
  "caller-edge": [k(""), plain],
  "caller-lab": [k("5"), plain],
  "caller-cron": [k("4"), plain],
  "caller-readme": [["-n", "-k", "4", "{dir}"], plain],
  "caller-missing-dir": [["-k", "3", "{dir}/nope"], []],
  "held": [k("2"), held],
  "held-dry": [["-n", "-k", "2", "{dir}"], held],
  "hyphen-hosts": [k("2"), hyphen],
  "odd-names": [k("2"), odd],
  "spaced-host": [k("2"), spaced],
  "empty-dir": [k("2"), []],
  "not-a-dir": [["-k", "2", "{dir}/notes.txt"], ["notes.txt"]],
  "default-keep": [["{dir}"], plain],
  "attached": [["-k4", "{dir}"], plain],
  "bundled": [["-nk", "4", "{dir}"], plain],
  "keep-negative": [k("-1"), plain],
  "keep-word": [k("all"), plain],
  "keep-decimal": [k("1.5"), plain],
  "keep-leading-zero": [k("010"), days("alpha", 12)],
  "no-dir": [["-k", "2"], []],
  "unknown-option": [["-x", "{dir}"], plain],
  "keep-no-value": [["-k"], []],
  "option-after-dir": [["{dir}", "-k", "1"], plain],
};
for (const [name, [args, files]] of Object.entries(cases))
  writeFileSync(join(import.meta.dir, "cases", `${name}.json`), JSON.stringify({ args, files }) + "\n");
