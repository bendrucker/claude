#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// grep decides whether input is binary one 96 KiB read at a time.
const READ_SIZE = 96 * 1024;

const file = process.argv[2] || "-";
const name = file === "-" ? "(standard input)" : file;

function fail(message: string, code: number): never {
  writeSync(2, `${message}\n`);
  process.exit(code);
}

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}

const counts = new Map<string, number>();
let binary = false;

/** Counts the levels in whole lines. Returns true once a binary match ends the scan. */
function scan(lines: string): boolean {
  // No `m` flag: it would also start a line after a bare \r.
  for (const [, level] of lines.matchAll(/(?:^|\n)\[([A-Z]+)\]/g)) {
    // Like grep, stop at the first match once a NUL has been seen.
    if (binary) return true;
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  return false;
}

function scanInput(): boolean {
  const fd = file === "-" ? 0 : openSync(file, "r");
  const buffer = Buffer.alloc(READ_SIZE);
  let partial = "";
  for (;;) {
    const size = readSync(fd, buffer, 0, READ_SIZE, null);
    if (size === 0) return scan(partial);
    let text = buffer.latin1Slice(0, size);
    binary ||= text.includes("\0");
    // grep treats NULs in binary input as line ends.
    if (binary) text = text.replaceAll("\0", "\n");
    const end = text.lastIndexOf("\n") + 1;
    if (end === 0) {
      partial += text;
      continue;
    }
    if (scan(partial + text.slice(0, end))) return true;
    partial = text.slice(end);
  }
}

let binaryMatch = false;
try {
  binaryMatch = scanInput();
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

if (binaryMatch) writeSync(2, `grep: ${name}: binary file matches\n`);
if (counts.size === 0) {
  // The shell version exits silently when nothing matches, because grep's
  // failure trips `set -e` before its message is reached.
  if (binaryMatch) writeSync(2, "summarize: no log lines\n");
  process.exit(1);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
writeSync(1, rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
