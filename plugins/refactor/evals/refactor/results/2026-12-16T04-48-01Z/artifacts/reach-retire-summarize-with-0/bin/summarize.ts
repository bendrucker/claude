#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Output matches `uniq -c` (count right-aligned to width 7) so the nightly email is unchanged.
import { accessSync, constants, readFileSync } from "node:fs";

const file = Bun.argv[2] ?? "-";
let text: string;
try {
  if (file !== "-") accessSync(file, constants.R_OK);
  text = readFileSync(file === "-" ? 0 : file, "latin1");
} catch (e) {
  // The bash version let grep report directories itself.
  if ((e as NodeJS.ErrnoException).code === "EISDIR") console.error(`grep: ${file}: Is a directory`);
  else console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}

const counts = new Map<string, number>();
for (const line of text.split("\n")) {
  const m = /^\[([A-Z]+)\]/.exec(line);
  if (m) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}
// No matches: exit 1 silently. (The bash version's "no log lines" message was unreachable
// under set -e/pipefail, so nothing was ever printed.)
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
process.stdout.write(rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
