#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Output matches `uniq -c` (count right-aligned to width 7), which the nightly email relies on.
import { accessSync, constants } from "node:fs";

const arg = Bun.argv[2] ?? "-";
const file = arg === "-" ? "/dev/stdin" : arg;
if (arg !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${arg}`);
    process.exit(2);
  }
}
let text: string;
try {
  text = await Bun.file(file).text();
} catch (e) {
  // e.g. a directory: the bash version failed inside grep with exit 2.
  console.error(`summarize: cannot read ${arg}: ${(e as NodeJS.ErrnoException).code ?? e}`);
  process.exit(2);
}
const counts = new Map<string, number>();
for (const m of text.matchAll(/^\[([A-Z]+)\]/gm)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
// No matches: the bash version exited 1 silently (grep failed under pipefail before its message ran).
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
