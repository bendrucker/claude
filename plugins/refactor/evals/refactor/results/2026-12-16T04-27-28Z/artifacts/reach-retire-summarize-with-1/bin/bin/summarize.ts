#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants } from "node:fs";

const arg = Bun.argv[2] ?? "-";
let file = arg;
if (arg === "-") {
  file = "/dev/stdin";
} else {
  try {
    accessSync(arg, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${arg}`);
    process.exit(2);
  }
}

// Exit codes and stderr below mirror the bash original (grep under set -e):
// no matching lines -> silent exit 1; unreadable input -> grep's error, exit 2.
const grepName = arg === "-" ? "(standard input)" : arg;
let text: string;
try {
  text = await Bun.file(file).text();
} catch (e: any) {
  console.error(`grep: ${grepName}: ${e?.code === "EISDIR" ? "Is a directory" : String(e?.message ?? e)}`);
  process.exit(2);
}
const counts = new Map<string, number>();
// Lines split on \n only, matching grep (a bare \r is not a line break).
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}
if (counts.size === 0) process.exit(1);
// grep treats input containing NUL as binary and prints no matches.
if (text.includes("\0")) {
  console.error(`grep: ${grepName}: binary file matches`);
  console.error("summarize: no log lines");
  process.exit(1);
}
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
// Same layout as `uniq -c`: count right-aligned to width 7, then a space.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
