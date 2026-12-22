#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize (bash: grep -oE '^\[[A-Z]+\]' | tr | sort | uniq -c | sort).
// Mirrors its observable behavior, including grep's quirks:
//  - no matching lines (or empty input): exit 1 with no output (pipefail exits
//    before the "no log lines" message is reached)
//  - input containing a NUL byte is "binary": grep warns on stderr and stops
//    printing matches from the 96 KiB read buffer holding the first NUL onward
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const GREP_BUFSIZE = 98304; // GNU grep's read buffer size (96 KiB)
const LEVEL = /^\[([A-Z]+)\]/;

const file = process.argv[2] ?? "-";
const isStdin = file === "-";

if (!isStdin) {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    process.stderr.write(`summarize: cannot read ${file}\n`);
    process.exit(2);
  }
  if (statSync(file).isDirectory()) {
    process.stderr.write(`grep: ${file}: Is a directory\n`);
    process.exit(2);
  }
}

const data: Buffer = readFileSync(isStdin ? 0 : file);
const nul = data.indexOf(0);
// Lines must end before this offset for their match to be printed.
const cutoff = nul < 0 ? Infinity : Math.floor(nul / GREP_BUFSIZE) * GREP_BUFSIZE;

const counts = new Map<string, number>();
let anyMatch = false;
let start = 0;
while (start < data.length) {
  let end = data.indexOf(0x0a, start);
  if (end < 0) end = data.length;
  // latin1 keeps bytes 1:1; the pattern is ASCII-only.
  const m = LEVEL.exec(data.toString("latin1", start, end));
  if (m) {
    anyMatch = true;
    if (end < cutoff) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  }
  start = end + 1;
}

if (!anyMatch) process.exit(1);
if (nul >= 0) {
  process.stderr.write(`grep: ${isStdin ? "(standard input)" : file}: binary file matches\n`);
}
if (counts.size === 0) {
  process.stderr.write("summarize: no log lines\n");
  process.exit(1);
}

const rows = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
process.stdout.write(rows.map(([lvl, n]) => `${String(n).padStart(7)} ${lvl}\n`).join(""));
