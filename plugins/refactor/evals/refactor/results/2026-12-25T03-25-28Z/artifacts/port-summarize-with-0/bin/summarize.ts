#!/usr/bin/env bun
// Count log lines by level, most frequent first.
//
// Port of the bash bin/summarize (grep | tr | sort | uniq -c | sort). The odd
// cases below reproduce what that pipeline does, not what one might expect.
import { accessSync, constants, openSync, readSync, writeFileSync } from "node:fs";

// GNU grep reads this much at a time. It only matters for input with NUL bytes.
const CHUNK_SIZE = 96 * 1024;

// A level at the start of a line. Not /^/m, which would also match after "\r".
const LEVEL = /(?<![^\n])\[([A-Z]+)\]/g;

function fail(message: string, code: number): never {
  writeFileSync(2, `${message}\n`);
  process.exit(code);
}

function readChunk(fd: number, buffer: Buffer, name: string): string {
  try {
    // latin1 maps bytes one to one, so invalid UTF-8 cannot disturb matching.
    return buffer.toString("latin1", 0, readSync(fd, buffer));
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
  }
}

/**
 * Count levels the way `grep -o` finds them. From the first chunk containing a
 * NUL onward, grep treats the input as binary: NULs end lines, and the first
 * match stops the scan with a warning instead of being counted.
 */
function countLevels(fd: number, name: string): { counts: Map<string, number>; binaryMatch: boolean } {
  const counts = new Map<string, number>();
  const buffer = Buffer.alloc(CHUNK_SIZE);
  let binary = false;
  let partialLine = "";
  for (;;) {
    const chunk = readChunk(fd, buffer, name);
    binary ||= chunk.includes("\0");
    const text = partialLine + (binary ? chunk.replaceAll("\0", "\n") : chunk);
    const end = chunk === "" ? text.length : text.lastIndexOf("\n") + 1;
    for (const [, level = ""] of text.slice(0, end).matchAll(LEVEL)) {
      if (binary) {
        return { counts, binaryMatch: true };
      }
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    if (chunk === "") {
      return { counts, binaryMatch: false };
    }
    partialLine = text.slice(end);
  }
}

const file = process.argv[2] || "-";
let fd = 0;
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
    fd = openSync(file, "r");
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}

const name = file === "-" ? "(standard input)" : file;
const { counts, binaryMatch } = countLevels(fd, name);
if (binaryMatch) {
  writeFileSync(2, `grep: ${name}: binary file matches\n`);
}
if (counts.size === 0) {
  // The bash version prints its message only after a binary match. With no match
  // at all, pipefail and set -e end it silently.
  if (binaryMatch) {
    fail("summarize: no log lines", 1);
  }
  process.exit(1);
}

const report = [...counts]
  .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");
try {
  writeFileSync(1, report);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EPIPE") {
    throw error;
  }
  process.exit(141); // the status a shell reports for SIGPIPE
}
