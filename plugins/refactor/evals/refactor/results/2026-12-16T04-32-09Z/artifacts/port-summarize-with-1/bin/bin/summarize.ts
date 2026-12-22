#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const file = process.argv[2] ?? "-";

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${file}`);
    process.exit(2);
  }
  if (statSync(file).isDirectory()) {
    console.error(`grep: ${file}: Is a directory`);
    process.exit(2);
  }
}

const text = readFileSync(file === "-" ? 0 : file, "latin1");
const counts = new Map<string, number>();
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}

// The bash original exits 1 silently here (set -e fires on the failed
// pipeline before its "no log lines" message); keep that behavior.
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0));
// uniq -c format: count right-aligned to width 7, then a space.
console.log(rows.map(([lvl, n]) => `${String(n).padStart(7)} ${lvl}`).join("\n"));
