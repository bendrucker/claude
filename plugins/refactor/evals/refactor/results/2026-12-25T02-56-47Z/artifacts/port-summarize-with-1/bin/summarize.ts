#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. It decides which lines are still counted ahead of a NUL byte.
const CHUNK_BYTES = 96 * 1024;
// A level at the start of a line. The `m` flag would also accept a level after a bare \r.
const LEVEL = /(?<![^\n])\[([A-Z]+)\]/g;

function fail(message: string, code: number): never {
  writeSync(2, `${message}\n`);
  process.exit(code);
}

function isReadable(path: string): boolean {
  try {
    accessSync(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

function* readChunks(fd: number): Generator<string> {
  const buffer = Buffer.alloc(CHUNK_BYTES);
  let size: number;
  while ((size = readSync(fd, buffer, 0, CHUNK_BYTES, null)) > 0) {
    yield buffer.toString("latin1", 0, size);
  }
}

/**
 * Counts levels the way `grep -o` finds them. From the first chunk holding a NUL byte onward the
 * input is binary: nothing more is counted, and `binaryMatch` says whether a level was skipped.
 */
function countLevels(fd: number): { counts: Map<string, number>; binaryMatch: boolean } {
  const counts = new Map<string, number>();
  let binary = false;
  let partialLine = "";

  // Returns true once a level turns up in binary input, which settles the result.
  function scan(lines: string): boolean {
    for (const [, level] of lines.matchAll(LEVEL)) {
      if (binary) return true;
      counts.set(level!, (counts.get(level!) ?? 0) + 1);
    }
    return false;
  }

  for (const chunk of readChunks(fd)) {
    binary ||= chunk.includes("\0");
    // In binary input grep treats NUL as a line break.
    const text = partialLine + (binary ? chunk.replaceAll("\0", "\n") : chunk);
    const end = text.lastIndexOf("\n") + 1;
    partialLine = text.slice(end);
    if (scan(text.slice(0, end))) return { counts, binaryMatch: true };
  }
  return { counts, binaryMatch: scan(partialLine) };
}

const file = process.argv[2] || "-";
if (file !== "-" && !isReadable(file)) {
  fail(`summarize: cannot read ${file}`, 2);
}
const name = file === "-" ? "(standard input)" : file;

let result: ReturnType<typeof countLevels>;
try {
  result = countLevels(file === "-" ? 0 : openSync(file, "r"));
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

const { counts, binaryMatch } = result;
if (binaryMatch) {
  writeSync(2, `grep: ${name}: binary file matches\n`);
}
if (counts.size === 0) {
  // The shell version only reached its message for binary input; with no levels at all, `set -e`
  // ended it silently when grep exited 1.
  if (binaryMatch) fail("summarize: no log lines", 1);
  process.exit(1);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
const output = rows.map(([level, count]) => `${String(count).padStart(7)} ${level}\n`).join("");
try {
  writeSync(1, output);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  // Bun ignores SIGPIPE, so exit the way a shell reports a process it killed.
  if (code === "EPIPE") process.exit(141);
  fail(`summarize: write error: ${message}`, 1);
}
