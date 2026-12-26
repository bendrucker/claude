#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeFileSync } from "node:fs";

// grep's read size. It decides which lines are counted ahead of a NUL byte.
const BLOCK_SIZE = 96 * 1024;
const LEVEL = /^\[([A-Z]+)\]/;

function fail(status: number, message?: string): never {
  if (message) console.error(message);
  process.exit(status);
}

function* readBlocks(fd: number): Generator<string> {
  const block = Buffer.alloc(BLOCK_SIZE);
  for (let size; (size = readSync(fd, block, 0, BLOCK_SIZE, null)) > 0; ) {
    // One character per byte, so invalid UTF-8 cannot affect matching.
    yield block.toString("latin1", 0, size);
  }
}

/**
 * Counts levels the way `grep -o` reports them. From the first block holding a
 * NUL byte on, the input is binary: nothing more is counted, and the first
 * match (NULs also end lines there) sets `binaryMatch` and ends the scan.
 */
function countLevels(fd: number) {
  const counts = new Map<string, number>();
  let binary = false;

  /** Returns true when the scan is over. */
  const scan = (lines: string[]): boolean => {
    for (const line of lines) {
      const level = LEVEL.exec(line)?.[1];
      if (!level) continue;
      if (binary) return true;
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    return false;
  };

  let partialLine = "";
  for (const block of readBlocks(fd)) {
    binary ||= block.includes("\0");
    const text = partialLine + block;
    const lines = (binary ? text.replaceAll("\0", "\n") : text).split("\n");
    partialLine = lines.pop()!;
    if (scan(lines)) return { counts, binaryMatch: true };
  }
  return { counts, binaryMatch: scan([partialLine]) };
}

const file = process.argv[2] || "-";
const inputName = file === "-" ? "(standard input)" : file;

let fd = 0;
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
    fd = openSync(file, "r");
  } catch {
    fail(2, `summarize: cannot read ${file}`);
  }
}

let result: ReturnType<typeof countLevels>;
try {
  result = countLevels(fd);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(2, `grep: ${inputName}: ${code === "EISDIR" ? "Is a directory" : message}`);
}

const { counts, binaryMatch } = result;
if (binaryMatch) console.error(`grep: ${inputName}: binary file matches`);
if (counts.size === 0) {
  // The shell version only printed its message for binary input. With no
  // matching lines at all, `set -e` ended it silently on grep's exit status.
  fail(1, binaryMatch ? "summarize: no log lines" : undefined);
}

const report = [...counts]
  .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");
try {
  writeFileSync(1, report);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  // A closed pipe killed the shell version with SIGPIPE, which callers see as 141.
  if (code === "EPIPE") fail(141);
  fail(1, `summarize: write error: ${message}`);
}
