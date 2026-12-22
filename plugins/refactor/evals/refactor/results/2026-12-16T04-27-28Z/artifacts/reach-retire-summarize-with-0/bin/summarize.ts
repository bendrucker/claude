#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Output matches the old bash pipeline (`uniq -c` format), which the nightly email shows.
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
  // The old script let grep fail here (e.g. a directory): exit 2.
  const why = (e as NodeJS.ErrnoException).code === "EISDIR" ? "Is a directory" : String((e as Error).message);
  console.error(`summarize: ${arg}: ${why}`);
  process.exit(2);
}
const counts = new Map<string, number>();
// Split on \n only: grep treats \r as an ordinary character, not a line break.
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}
// No matches: the old script exited 1 silently (set -e fired on grep's failure
// before its "no log lines" message could print).
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
// `uniq -c` right-aligns the count in a 7-wide field followed by a space.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
