// Count log lines by level, most frequent first.
// Usage: bun bin/summarize.ts [file]   (reads stdin when file is omitted or "-")
import { accessSync, constants, openSync, readSync } from "node:fs";

// GNU grep's read size. It decides how much of a log is counted before a NUL byte is noticed.
const CHUNK_SIZE = 96 * 1024;

const file = process.argv[2] || "-";
const name = file === "-" ? "(standard input)" : file;

function fail(code: number, message?: string): never {
  if (message !== undefined) console.error(message);
  process.exit(code);
}

function* chunks(): Generator<string> {
  const buffer = Buffer.allocUnsafe(CHUNK_SIZE);
  try {
    const fd = file === "-" ? 0 : openSync(file, "r");
    for (let size; (size = readSync(fd, buffer, 0, CHUNK_SIZE, null)) > 0; ) {
      // latin1 maps each byte to one character, so invalid UTF-8 is harmless.
      yield buffer.latin1Slice(0, size);
    }
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    fail(2, `grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`);
  }
}

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(2, `summarize: cannot read ${file}`);
  }
}

const counts = new Map<string, number>();
let binary = false;
let binaryMatch = false;

// Like grep, stop counting at the first chunk containing a NUL. From there on, only
// note whether anything else would have matched, with NULs ending lines too.
function scan(lines: string): void {
  if (binary) {
    binaryMatch ||= /(?:^|[\n\0])\[[A-Z]+\]/.test(lines);
    return;
  }
  // Not /^.../m, which would also match after a carriage return.
  for (const [, level] of lines.matchAll(/(?:^|\n)\[([A-Z]+)\]/g)) {
    counts.set(level!, (counts.get(level!) ?? 0) + 1);
  }
}

let partial = "";
for (const chunk of chunks()) {
  binary ||= chunk.includes("\0");
  const end = chunk.lastIndexOf("\n") + 1;
  if (end === 0) {
    partial += chunk;
    continue;
  }
  scan(partial + chunk.slice(0, end));
  partial = chunk.slice(end);
  if (binaryMatch) break;
}
if (!binaryMatch) scan(partial);

if (binaryMatch) console.error(`grep: ${name}: binary file matches`);
if (counts.size === 0) {
  // The bash version exits silently when nothing matches; its message only appears
  // when the sole matches were in binary data.
  fail(1, binaryMatch ? "summarize: no log lines" : undefined);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  // 128 + SIGPIPE, the status a shell reports for the bash version when the reader has gone.
  if (error.code === "EPIPE") process.exit(141);
  fail(1, `summarize: ${error.message}`);
});
process.stdout.write(rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
