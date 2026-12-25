#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. It decides which matches still count in a log that
// contains NUL bytes; see countLevels.
const BLOCK_SIZE = 96 * 1024;

function fail(message: string, code: number): never {
  writeSync(2, `${message}\n`);
  process.exit(code);
}

function* readBlocks(fd: number): Generator<string> {
  const buffer = Buffer.alloc(BLOCK_SIZE);
  let size: number;
  while ((size = readSync(fd, buffer, 0, BLOCK_SIZE, null)) > 0) {
    // latin1 maps bytes to characters one to one, so invalid UTF-8 is harmless.
    yield buffer.toString("latin1", 0, size);
  }
}

// Matches grep's handling of binary input: from the first block containing a
// NUL onwards nothing is counted, and a match there is only reported on stderr.
// NULs then also end lines.
function countLevels(fd: number, label: string): { counts: Map<string, number>; matched: boolean } {
  const counts = new Map<string, number>();
  let binary = false;
  let partial = "";

  // Returns true once the rest of the input cannot change the result.
  function scan(lines: string): boolean {
    const text = binary ? lines.replaceAll("\0", "\n") : lines;
    for (const [, level] of text.matchAll(/(?:^|\n)\[([A-Z]+)\]/g)) {
      if (binary) {
        writeSync(2, `grep: ${label}: binary file matches\n`);
        return true;
      }
      counts.set(level!, (counts.get(level!) ?? 0) + 1);
    }
    return false;
  }

  for (const block of readBlocks(fd)) {
    binary ||= block.includes("\0");
    const end = block.lastIndexOf("\n") + 1;
    if (end === 0) {
      partial += block;
      continue;
    }
    if (scan(partial + block.slice(0, end))) {
      return { counts, matched: true };
    }
    partial = block.slice(end);
  }
  const matched = scan(partial);
  return { counts, matched: matched || counts.size > 0 };
}

function isReadable(path: string): boolean {
  try {
    accessSync(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

const file = process.argv[2] || "-";
if (file !== "-" && !isReadable(file)) {
  fail(`summarize: cannot read ${file}`, 2);
}

const label = file === "-" ? "(standard input)" : file;
let result: ReturnType<typeof countLevels>;
try {
  result = countLevels(file === "-" ? 0 : openSync(file, "r"), label);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${label}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

if (!result.matched) {
  // The bash version exits here silently: `set -e` stops it when grep finds
  // nothing, before it reaches its "no log lines" message.
  process.exit(1);
}
if (result.counts.size === 0) {
  fail("summarize: no log lines", 1);
}

const report = [...result.counts]
  .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");
try {
  writeSync(1, report);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  if (code === "EPIPE") {
    process.exit(141); // what a shell reports for death by SIGPIPE
  }
  fail(`summarize: write error: ${message}`, 1);
}
