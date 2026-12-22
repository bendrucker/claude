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
    // Matches what the bash version surfaced via grep.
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

// The bash version exits 1 silently here (set -e aborts on grep's status
// before its "no log lines" message can print), so stay silent too.
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
process.stdout.write(rows.map(([k, n]) => `${String(n).padStart(7)} ${k}`).join("\n") + "\n");
