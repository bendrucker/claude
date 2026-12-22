#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize (bash); output and exit codes match it.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const arg = process.argv[2];
const file = arg === undefined || arg === "" ? "-" : arg;

function fail(msg: string, code: number): never {
  if (msg) process.stderr.write(msg + "\n");
  process.exit(code);
}

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
  if (statSync(file).isDirectory()) fail(`grep: ${file}: Is a directory`, 2);
}

const data: Buffer = readFileSync(file === "-" ? 0 : file);
// latin1 keeps every byte as one char, so non-UTF-8 input can't corrupt matching.
const text = data.toString("latin1");

const counts = new Map<string, number>();
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}

// The bash version runs `set -o pipefail`: when grep matches nothing it exits 1
// and the script dies silently with status 1.
if (counts.size === 0) process.exit(1);

// grep treats input containing NUL as binary: it reports a match on stderr
// instead of printing matches, so the summary comes out empty.
if (data.includes(0)) {
  const name = file === "-" ? "(standard input)" : file;
  process.stderr.write(`grep: ${name}: binary file matches\n`);
  fail("summarize: no log lines", 1);
}

const rows = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
process.stdout.write(rows.map(([lvl, n]) => `${String(n).padStart(7)} ${lvl}\n`).join(""));
