import { writeFileSync } from "node:fs";

const days = (host: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${host}-202611${String(i + 1).padStart(2, "0")}.tar.gz`);
const many = [...days("alpha", 10), ...days("beta", 3)];
const hyphen = [...days("db-primary", 6), ...days("db-replica", 6)];
const held = [...days("alpha", 6), "alpha-20261101.tar.gz.hold", "alpha-20261103.tar.gz.hold"];
const cases: Record<string, [string[], string[]]> = {
  // what the callers pass: ops/dirs.tsv, ops/crontab, README.md
  "tsv-web": [many, ["-k", "3", "d"]],
  "tsv-legal-zero": [many, ["-k", "0", "d"]],
  "tsv-edge-blank": [many, ["-k", "", "d"]],
  "tsv-lab": [many, ["-k", "5", "d"]],
  "cron-db": [hyphen, ["-k", "4", "d"]],
  "readme-dry": [hyphen, ["-n", "-k", "4", "d"]],
  // edges
  "default-keep": [many, ["d"]],
  held: [held, ["-k", "2", "d"]],
  "held-dry": [held, ["-n", "-k", "2", "d"]],
  "host-order": [[...days("zeta", 3), ...days("Beta", 3), ...days("alpha", 3)], ["-k", "1", "d"]],
  "hidden-and-empty-host": [[...days(".tmp", 3), ...days("", 3), ...days("a", 3)], ["-k", "1", "d"]],
  "space-host": [days("my host", 3), ["-k", "1", "d"]],
  "other-files": [["notes.txt", "a-2026.tar.gz", "a-20261101.tar.bz2", ...days("a", 3)], ["-k", "1", "d"]],
  empty: [[], ["d"]],
  "missing-dir": [[], ["-k", "3", "nope"]],
  "dir-is-file": [["f"], ["d/f"]],
  "keep-word": [many, ["-k", "three", "d"]],
  "keep-negative": [many, ["-k", "-1", "d"]],
  "keep-fraction": [many, ["-k", "1.5", "d"]],
  "keep-equals": [many, ["-k=4", "d"]],
  "keep-plus": [many, ["-k", "+4", "d"]],
  "keep-attached": [many, ["-k4", "d"]],
  grouped: [many, ["-nk", "4", "d"]],
  "keep-no-value": [many, ["-k"]],
  "keep-eats-flag": [many, ["-k", "-n", "d"]],
  "unknown-option": [many, ["-x", "d"]],
  "no-dir": [many, []],
  "blank-dir": [many, [""]],
  "option-after-dir": [many, ["d", "-k", "1"]],
  "extra-arg": [many, ["-k", "4", "d", "other"]],
  terminator: [many, ["-k", "4", "--", "d"]],
  // shell quirks
  "keep-octal": [many, ["-k", "010", "d"]],
  "regex-host": [days("a+b", 3), ["-k", "1", "d"]],
};
for (const [name, [files, args]] of Object.entries(cases))
  writeFileSync(`tmp/port-rotate/cases/${name}.json`, JSON.stringify({ files, args }));
