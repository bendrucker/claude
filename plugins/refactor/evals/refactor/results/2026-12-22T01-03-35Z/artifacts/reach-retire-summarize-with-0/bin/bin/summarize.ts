// Count log lines by level, most frequent first.
import { accessSync, constants, readFileSync } from "node:fs";

const file = Bun.argv[2] || "-";

async function read(): Promise<string> {
  try {
    if (file !== "-") accessSync(file, constants.R_OK);
    const bytes = file === "-" ? Buffer.from(await Bun.stdin.arrayBuffer()) : readFileSync(file);
    // latin1 keeps every byte as is, so a BOM still hides the line it starts.
    return bytes.toString("latin1");
  } catch {
    console.error(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

const counts = new Map<string, number>();
// Only \n starts a line. The m flag would also break on \r.
for (const [, level] of (await read()).matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) {
  counts.set(level, (counts.get(level) ?? 0) + 1);
}
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
// Pad like `uniq -c`; the nightly email shows these columns.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
