// Count log lines by level, most frequent first.
import { accessSync, constants } from "node:fs";

const file = Bun.argv[2] || "-";
let bytes: ArrayBuffer;
try {
  if (file !== "-") accessSync(file, constants.R_OK);
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).arrayBuffer();
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}

// latin1 keeps every byte: utf8 decoding would drop a BOM and rewrite invalid bytes.
const text = Buffer.from(bytes).toString("latin1");
const counts = new Map<string, number>();
// Not /^/m, which also starts a line after a bare \r.
for (const m of text.matchAll(/(?:^|\n)\[([A-Z]+)\]/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);

// Callers rely on a nonzero exit when there is nothing to report.
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
