#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize; output format and exit codes match it (see notes below).
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const arg = process.argv[2];
const file = arg ? arg : "-"; // bash ${1:--}: unset or empty means stdin

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    process.stderr.write(`summarize: cannot read ${file}\n`);
    process.exit(2);
  }
  if (statSync(file).isDirectory()) {
    // The bash version passes directories through to grep, which rejects them.
    process.stderr.write(`grep: ${file}: Is a directory\n`);
    process.exit(2);
  }
}

const bytes = file === "-" ? readFileSync(0) : readFileSync(file);
// latin1 maps bytes 1:1, so invalid UTF-8 can't disturb the ASCII-only match.
const text = bytes.toString("latin1");
const levelRe = /^\[([A-Z]+)\]/;

const counts = new Map<string, number>();
let matched = false;
for (const line of text.split("\n")) {
  const m = levelRe.exec(line);
  if (!m) continue;
  matched = true;
  counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}

// No match: grep exits 1, and pipefail + set -e end the bash script silently.
if (!matched) process.exit(1);

// A NUL byte makes grep treat the file as binary: it suppresses the matches,
// prints a notice, and exits 0, so the script reaches its "no log lines" branch.
if (bytes.includes(0)) {
  const label = file === "-" ? "(standard input)" : file;
  process.stderr.write(`grep: ${label}: binary file matches\n`);
  process.stderr.write("summarize: no log lines\n");
  process.exit(1);
}

// sort -k1,1nr -k2,2: count descending, then level. Levels are [A-Z]+, so
// plain code-unit order equals the collation sort uses.
const rows = [...counts].sort(([a, x], [b, y]) =>
  y - x || (a < b ? -1 : a > b ? 1 : 0),
);
// uniq -c prints counts as %7d followed by a space.
process.stdout.write(
  rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""),
);
