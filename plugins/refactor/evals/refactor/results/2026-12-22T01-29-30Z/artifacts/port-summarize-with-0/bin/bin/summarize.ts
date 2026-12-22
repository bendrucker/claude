#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, closeSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. It decides how much of a file containing NUL bytes is
// counted before grep treats the rest as binary.
const CHUNK_SIZE = 96 * 1024;

const file = process.argv[2] || "-";
const fromStdin = file === "-";
const displayName = fromStdin ? "(standard input)" : file;

function warn(message: string): void {
  writeSync(2, `${message}\n`);
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}

if (!fromStdin) {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    warn(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

/** Levels of the lines in `text`. Not an `m` regex: `^` would also match after \r and U+2028. */
function levels(text: string): string[] {
  return Array.from(text.matchAll(/(?:^|\n)\[([A-Z]+)\]/g), (match) => match[1]!);
}

/**
 * Count levels the way `grep -o` reads a file: once a chunk contains a NUL byte
 * the input is binary, so later matches are reported on stderr, not counted.
 */
function countLevels(fd: number): { counts: Map<string, number>; matched: boolean } {
  const counts = new Map<string, number>();
  const buffer = Buffer.alloc(CHUNK_SIZE);
  let partialLine = "";
  let binary = false;

  /** Returns false when the rest of the input no longer matters. */
  const scan = (text: string): boolean => {
    const found = levels(text);
    if (binary && found.length > 0) {
      warn(`grep: ${displayName}: binary file matches`);
      return false;
    }
    for (const level of found) counts.set(level, (counts.get(level) ?? 0) + 1);
    return true;
  };

  while (true) {
    const size = readSync(fd, buffer, 0, CHUNK_SIZE, null);
    if (size === 0) break;
    // latin1 keeps one character per byte, so invalid UTF-8 passes through.
    let chunk = buffer.latin1Slice(0, size);
    binary ||= chunk.includes("\0");
    if (binary) chunk = chunk.replaceAll("\0", "\n");

    const end = chunk.lastIndexOf("\n") + 1;
    if (end === 0) {
      partialLine += chunk;
      continue;
    }
    const lines = partialLine + chunk.slice(0, end);
    partialLine = chunk.slice(end);
    if (!scan(lines)) return { counts, matched: true };
  }
  const finished = scan(partialLine);
  return { counts, matched: !finished || counts.size > 0 };
}

let result: ReturnType<typeof countLevels>;
try {
  const fd = fromStdin ? 0 : openSync(file, "r");
  result = countLevels(fd);
  if (!fromStdin) closeSync(fd);
} catch (error) {
  const reason = errorCode(error) === "EISDIR" ? "Is a directory" : (error as Error).message;
  warn(`grep: ${displayName}: ${reason}`);
  process.exit(2);
}

// The bash version exits silently here: `set -e` stops it when grep finds
// nothing, so its "no log lines" message only appears for binary input.
if (!result.matched) process.exit(1);
if (result.counts.size === 0) {
  warn("summarize: no log lines");
  process.exit(1);
}

const report = [...result.counts]
  .sort(([levelA, a], [levelB, b]) => b - a || (levelA < levelB ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");

try {
  const bytes = Buffer.from(report);
  let written = 0;
  while (written < bytes.length) written += writeSync(1, bytes, written);
} catch (error) {
  if (errorCode(error) === "EPIPE") process.exit(141); // what a shell reports for SIGPIPE
  warn(`summarize: write error: ${(error as Error).message}`);
  process.exit(1);
}
