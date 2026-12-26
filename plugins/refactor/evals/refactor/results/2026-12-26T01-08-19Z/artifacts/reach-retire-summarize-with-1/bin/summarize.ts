// Count log lines by level, most frequent first.
// Exits 1 if there are no log lines, 2 if the file cannot be read.
import { readFileSync } from "node:fs";

const file = process.argv[2] || "-";
let text: string;
try {
  // latin1 maps bytes one to one, so a BOM or invalid UTF-8 cannot alter what starts a line.
  text = readFileSync(file === "-" ? 0 : file, "latin1");
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}

const counts = new Map<string, number>();
// Only \n ends a line; the m flag would also accept \r.
for (const m of text.matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
