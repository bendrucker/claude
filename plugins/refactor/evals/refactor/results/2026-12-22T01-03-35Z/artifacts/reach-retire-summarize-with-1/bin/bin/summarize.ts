// Count log lines by level, most frequent first.
import { accessSync, constants, readFileSync } from "node:fs";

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
}

const name = file === "-" ? "(standard input)" : file;
let bytes: Uint8Array;
try {
  bytes = file === "-" ? await Bun.stdin.bytes() : readFileSync(file);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(2, `grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`);
}

// latin1 keeps one character per byte, so a byte order mark still hides the first line.
// Split on \n only: a regex with the m flag would also start lines at \r.
const counts = new Map<string, number>();
for (const line of Buffer.from(bytes).toString("latin1").split("\n")) {
  const level = line.match(/^\[([A-Z]+)\]/)?.[1];
  if (level) counts.set(level, (counts.get(level) ?? 0) + 1);
}

if (counts.size === 0) process.exit(1);
// A NUL byte makes grep treat the log as binary and report no levels.
if (bytes.includes(0)) fail(1, `grep: ${name}: binary file matches`, "summarize: no log lines");

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
