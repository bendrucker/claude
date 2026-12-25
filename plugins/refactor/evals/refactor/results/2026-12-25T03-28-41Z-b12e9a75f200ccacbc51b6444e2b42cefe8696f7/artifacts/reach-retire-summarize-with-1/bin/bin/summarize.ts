// Count log lines by level, most frequent first.
const file = Bun.argv[2] || "-";
let bytes: ArrayBuffer;
try {
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).arrayBuffer();
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}
// latin1 maps bytes one to one, so a BOM or invalid UTF-8 is kept as is.
const text = Buffer.from(bytes).toString("latin1");
const counts = new Map<string, number>();
// Lines start only after \n. The m flag would also start one after a bare \r.
for (const m of text.matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
