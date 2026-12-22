// Count log lines by level, most frequent first.
// Output, stderr and exit codes match the grep | sort | uniq -c script this replaced.
const file = Bun.argv[2] || "-";

let bytes: Uint8Array;
try {
  bytes = await (file === "-" ? Bun.stdin : Bun.file(file)).bytes();
} catch (error) {
  const isDirectory = (error as NodeJS.ErrnoException).code === "EISDIR";
  console.error(isDirectory ? `grep: ${file}: Is a directory` : `summarize: cannot read ${file}`);
  process.exit(2);
}

// latin1 maps every byte to one character, so invalid UTF-8 and a BOM reach the regex unchanged.
const text = Buffer.from(bytes).toString("latin1");

// grep reads 96 KiB blocks and stops printing matches at the first block holding a NUL byte.
const GREP_BLOCK = 96 * 1024;
const nul = text.indexOf("\0");
const binaryFrom = nul === -1 ? text.length : Math.floor(nul / GREP_BLOCK) * GREP_BLOCK;

const counts = new Map<string, number>();
let binaryMatch = false;
// Not /^.../m, which would also match after \r. In a binary block grep treats NUL as a line break.
for (const m of text.matchAll(/(?<![^\n\0])\[([A-Z]+)\]/g)) {
  const lineEnd = text.indexOf("\n", m.index);
  if (nul !== -1 && (lineEnd === -1 || lineEnd >= binaryFrom)) {
    console.error(`grep: ${file === "-" ? "(standard input)" : file}: binary file matches`);
    binaryMatch = true;
    break;
  }
  counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
}

if (counts.size === 0) {
  // A log with no matching lines has always exited 1 without a message.
  if (binaryMatch) console.error("summarize: no log lines");
  process.exit(1);
}

const rows = [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
