// Count log lines by level, most frequent first.
import { accessSync, constants } from "node:fs";

const file = Bun.argv[2] || "-";
const level = /(?<![^\n])\[([A-Z]+)\]/g;

let bytes: Buffer;
try {
  if (file !== "-") accessSync(file, constants.R_OK);
  bytes = Buffer.from(await (file === "-" ? Bun.stdin : Bun.file(file)).arrayBuffer());
} catch {
  console.error(`summarize: cannot read ${file}`);
  process.exit(2);
}

// The grep-based version stopped counting at the 96 KiB block holding the first
// NUL byte. Keep doing so, so that reports on such logs don't change.
const nul = bytes.indexOf(0);
let end = bytes.length;
if (nul !== -1) {
  const block = nul - (nul % (96 * 1024));
  end = block && bytes.lastIndexOf("\n", block - 1) + 1;
}
if (/[\n\0]\[[A-Z]+\]/.test(`\n${bytes.toString("latin1", end)}`)) {
  console.error(`summarize: ${file}: NUL byte in log, later lines not counted`);
}

const counts = new Map<string, number>();
for (const [, name] of bytes.toString("latin1", 0, end).matchAll(level)) {
  counts.set(name, (counts.get(name) ?? 0) + 1);
}
// No message: the nightly job has always failed silently on an empty log.
if (counts.size === 0) process.exit(1);

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
for (const [name, n] of rows) console.log(`${String(n).padStart(7)} ${name}`);
