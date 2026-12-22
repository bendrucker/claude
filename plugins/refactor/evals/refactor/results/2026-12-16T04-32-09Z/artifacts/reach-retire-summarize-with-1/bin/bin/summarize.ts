#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { readFileSync } from "node:fs";

const arg = Bun.argv[2] ?? "-";
let text: string;
try {
  text = readFileSync(arg === "-" ? 0 : arg, "utf8");
} catch {
  console.error(`summarize: cannot read ${arg}`);
  process.exit(2);
}
const counts = new Map<string, number>();
for (const m of text.matchAll(/^\[([A-Z]+)\]/gm)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
// The bash version exited 1 silently here (set -e aborted on grep's failure), so stay silent.
if (counts.size === 0) process.exit(1);
// Same order as `sort -k1,1nr -k2,2` (byte order on ties).
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
// Same format as `uniq -c`: count right-aligned to width 7, then a space.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
