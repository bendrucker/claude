// Count log lines by level, most frequent first.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

// grep reads in blocks of this size and stops reporting at the first block holding a NUL byte.
const GREP_BLOCK = 96 * 1024;

function fail(code: number, ...messages: string[]): never {
  for (const message of messages) console.error(message);
  process.exit(code);
}

const file = Bun.argv[2] || "-";
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(2, `summarize: cannot read ${file}`);
  }
  if (statSync(file).isDirectory()) fail(2, `grep: ${file}: Is a directory`);
}

// latin1 keeps one character per byte: no BOM stripping, and indexes are byte offsets.
const bytes = file === "-" ? Buffer.from(await Bun.stdin.arrayBuffer()) : readFileSync(file);
const text = bytes.toString("latin1");
const nul = text.indexOf("\0");
const end = nul < 0 ? text.length : text.lastIndexOf("\n", nul - (nul % GREP_BLOCK) - 1) + 1;

const counts = new Map<string, number>();
let suppressed = false;
// Only "\n" starts a new line, as in grep.
for (const m of text.matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) {
  if (m.index >= end) {
    suppressed = true;
    break;
  }
  counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}
if (suppressed) console.error(`grep: ${file === "-" ? "(standard input)" : file}: binary file matches`);

if (counts.size === 0) {
  // The bash script exited silently when grep matched nothing at all.
  if (!suppressed) process.exit(1);
  fail(1, "summarize: no log lines");
}

const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
