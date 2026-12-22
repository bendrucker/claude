// Count log lines by level, most frequent first.
const file = Bun.argv[2] || "-";
let bytes: Uint8Array;
try {
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).bytes();
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}
// latin1 keeps a leading BOM and invalid UTF-8 as ordinary characters.
const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
const counts = new Map<string, number>();
// Only \n ends a line; the m flag would also match after a bare \r.
for (const m of text.matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
// Exit 1 with no output, so bin/nightly fails when there is nothing to report.
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
