// Count log lines by level, most frequent first.
import { accessSync, constants, statSync } from "node:fs";

const file = Bun.argv[2] || "-";

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(`summarize: cannot read ${file}`);
  }
  if (statSync(file).isDirectory()) fail(`summarize: ${file}: Is a directory`);
}

const counts = new Map<string, number>();
function countLine(line: string) {
  const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
  if (level) counts.set(level, (counts.get(level) ?? 0) + 1);
}

// Split on \n only, over raw bytes: /m would also start a line after \r or U+2028,
// and UTF-8 decoding would drop a leading BOM.
const input = file === "-" ? Bun.stdin : Bun.file(file);
let rest = "";
for await (const chunk of input.stream()) {
  const lines = (rest + Buffer.from(chunk).toString("latin1")).split("\n");
  rest = lines.pop()!;
  lines.forEach(countLine);
}
countLine(rest);

if (counts.size === 0) process.exit(1);

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
// The nightly email shows this output verbatim; the padding matches `uniq -c`.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
