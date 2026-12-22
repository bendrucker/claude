#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize; output format and exit codes match it byte-for-byte.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const file = process.argv[2] ?? "-";

function fail(msg: string | null, code: number): never {
  if (msg !== null) process.stderr.write(msg + "\n");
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
// latin1 maps bytes 1:1, so invalid UTF-8 never disturbs the ASCII match.
const text = data.toString("latin1");
const counts = new Map<string, number>();
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}

// The bash version exits 1 with no message when grep finds nothing (set -e + pipefail).
if (counts.size === 0) fail(null, 1);

// grep treats input with NUL bytes as binary: it reports a match on stderr and prints nothing.
if (data.includes(0)) {
  const name = file === "-" ? "(standard input)" : file;
  process.stderr.write(`grep: ${name}: binary file matches\n`);
  fail("summarize: no log lines", 1);
}

const rows = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
process.stdout.write(rows.map(([lvl, n]) => `${String(n).padStart(7)} ${lvl}\n`).join(""));
