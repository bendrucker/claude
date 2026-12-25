#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// grep's read size. It decides which lines are still counted ahead of a NUL byte.
const CHUNK_BYTES = 96 * 1024;

// A level tag at the start of a line. NUL also ends a line, as in grep's binary mode.
// Not /^.../m, because that would treat a bare \r as a line break too.
const LEVEL = /(?<![^\n\0])\[([A-Z]+)\]/g;

function fail(message: string, code: number): never {
  writeSync(2, `${message}\n`);
  process.exit(code);
}

function countLevels(fd: number, label: string): Map<string, number> {
  const counts = new Map<string, number>();
  const chunk = Buffer.alloc(CHUNK_BYTES);
  let partialLine = "";
  let binary = false;

  while (true) {
    const size = readSync(fd, chunk, 0, CHUNK_BYTES, null);
    // latin1 maps bytes to characters one to one, so invalid UTF-8 is harmless.
    const text = partialLine + chunk.latin1Slice(0, size);
    binary ||= text.includes("\0");

    const end = size === 0 ? text.length : text.lastIndexOf("\n") + 1;
    for (const [, level] of text.slice(0, end).matchAll(LEVEL)) {
      // Like grep, stop at the first match once the input turns out to be binary.
      if (binary) {
        writeSync(2, `grep: ${label}: binary file matches\n`);
        if (counts.size === 0) fail("summarize: no log lines", 1);
        return counts;
      }
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    if (size === 0) return counts;
    partialLine = text.slice(end);
  }
}

const file = process.argv[2] || "-";
const label = file === "-" ? "(standard input)" : file;

let fd = 0;
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
    fd = openSync(file, "r");
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}

let counts: Map<string, number>;
try {
  counts = countLevels(fd, label);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${label}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

// Input without any level tags exits 1 with no message, as the shell version did.
if (counts.size === 0) process.exit(1);

const report = [...counts]
  .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");

try {
  writeSync(1, report);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  // 141 is what a shell reports for a process killed by SIGPIPE.
  if (code === "EPIPE") process.exit(141);
  fail(`summarize: write error: ${message}`, 1);
}
