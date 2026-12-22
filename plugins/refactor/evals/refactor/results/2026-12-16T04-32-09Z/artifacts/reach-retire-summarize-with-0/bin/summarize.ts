#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants } from "node:fs";

const arg = Bun.argv[2] ?? "-";
if (arg !== "-") {
  try {
    accessSync(arg, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${arg}`);
    process.exit(2);
  }
}
const text = await Bun.file(arg === "-" ? "/dev/stdin" : arg).text();
const counts = new Map<string, number>();
for (const m of text.matchAll(/^\[([A-Z]+)\]/gm)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
// The bash original exited 1 silently here (grep's failure tripped set -e before its message).
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
// Match `uniq -c`: count right-aligned to width 7.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
