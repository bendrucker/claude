// Count log lines by level, most frequent first.
// Usage: bun bin/summarize.ts [file|-]
const file = Bun.argv[2] || "-";

let bytes: Uint8Array;
try {
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).bytes();
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}
// latin1 maps each byte to one character, so a BOM or invalid UTF-8 is neither dropped nor rewritten.
const text = Buffer.from(bytes).toString("latin1");

// A NUL in the first 96 KiB made grep treat the log as binary and report nothing.
const nul = text.indexOf("\0");
const binary = nul !== -1 && nul < 96 * 1024;

const counts = new Map<string, number>();
// Only "\n" ends a line: a regex with the m flag would also split on a bare "\r".
for (const line of text.split("\n")) {
  const level = line.match(/^\[([A-Z]+)\]/)?.[1];
  if (level) counts.set(level, (counts.get(level) ?? 0) + 1);
}

if (counts.size === 0) process.exit(1);
if (binary) {
  console.error(`grep: ${file === "-" ? "(standard input)" : file}: binary file matches`);
  console.error("summarize: no log lines");
  process.exit(1);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
