// Count log lines by level, most frequent first.
const file = Bun.argv[2] || "-";
let bytes: Uint8Array;
try {
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).bytes();
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}
// A BOM is part of the first line, so that line does not start with "[".
const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
const counts = new Map<string, number>();
// Only "\n" ends a line. The regex "m" flag would also break on "\r" and U+2028.
for (const line of text.split("\n")) {
  const level = line.match(/^\[([A-Z]+)\]/)?.[1];
  if (level) counts.set(level, (counts.get(level) ?? 0) + 1);
}
if (counts.size === 0) process.exit(1);
const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
// Counts are padded to 7 columns, as `uniq -c` prints them.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
