#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeFileSync } from "node:fs";

const file = process.argv[2] || "-";
const warn = (message: string) => writeFileSync(2, `${message}\n`);

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    warn(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

const counts = new Map<string, number>();
// A NUL byte marks the input as binary, as in GNU grep: from the read that
// contains it onward, matches are reported on stderr instead of counted.
let binary = false;
let uncounted = false;

function count(line: string) {
  const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
  if (!level) return;
  if (binary) uncounted = true;
  else counts.set(level, (counts.get(level) ?? 0) + 1);
}

try {
  const fd = file === "-" ? 0 : openSync(file, "r");
  // GNU grep's read size, which decides how much is counted before a NUL.
  const buffer = Buffer.alloc(96 * 1024);
  let partial = "";
  for (let size; (size = readSync(fd, buffer, 0, buffer.length, null)) > 0; ) {
    const chunk = buffer.subarray(0, size);
    binary ||= chunk.includes(0);
    // latin1 keeps every byte as one character, so bad UTF-8 and BOMs survive.
    let text = chunk.toString("latin1");
    if (binary) text = text.replaceAll("\0", "\n");
    const lines = (partial + text).split("\n");
    partial = lines.pop()!;
    lines.forEach(count);
  }
  count(partial);
} catch (error) {
  const { code } = error as NodeJS.ErrnoException;
  const name = file === "-" ? "(standard input)" : file;
  warn(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : code}`);
  process.exit(2);
}

if (uncounted) warn(`grep: ${file === "-" ? "(standard input)" : file}: binary file matches`);

if (counts.size === 0) {
  // With no matches at all, the bash version exited before printing anything.
  if (uncounted) warn("summarize: no log lines");
  process.exit(1);
}

const report = [...counts]
  .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  .map(([level, n]) => `${String(n).padStart(7)} ${level}\n`)
  .join("");

try {
  writeFileSync(1, report);
} catch (error) {
  const { code } = error as NodeJS.ErrnoException;
  if (code === "EPIPE") process.exit(141); // what SIGPIPE gives the shell
  warn(`summarize: write error: ${code}`);
  process.exit(1);
}
