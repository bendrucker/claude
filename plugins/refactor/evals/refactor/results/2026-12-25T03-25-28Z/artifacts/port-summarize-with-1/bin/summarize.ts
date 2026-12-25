#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize; the comments mark behavior inherited from its grep pipeline.
import { accessSync, constants, openSync, readSync, writeFileSync } from "node:fs";

// GNU grep's read size. It decides which lines count when a file contains NUL bytes.
const CHUNK_SIZE = 96 * 1024;

function fail(code: number, message?: string): never {
  if (message !== undefined) {
    console.error(message);
  }
  process.exit(code);
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}

function isReadable(path: string): boolean {
  try {
    accessSync(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Count levels the way `grep -o` reports them. From the first chunk with a NUL
 * byte onward grep treats the input as binary: NULs end lines, matches are no
 * longer printed, and the first one stops the scan (`binaryMatch`).
 */
function countLevels(fd: number): { counts: Map<string, number>; binaryMatch: boolean } {
  const counts = new Map<string, number>();
  const chunk = Buffer.alloc(CHUNK_SIZE);
  let partialLine = "";
  let binary = false;

  for (;;) {
    const size = readSync(fd, chunk, 0, CHUNK_SIZE, null);
    // latin1 maps bytes one to one, so invalid UTF-8 cannot disturb the scan.
    let text = chunk.toString("latin1", 0, size);
    binary ||= text.includes("\0");
    if (binary) {
      text = text.replaceAll("\0", "\n");
    }

    const lines = (partialLine + text).split("\n");
    // At end of input an unterminated last line still counts.
    partialLine = size > 0 ? (lines.pop() ?? "") : "";
    for (const line of lines) {
      const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
      if (level === undefined) {
        continue;
      }
      if (binary) {
        return { counts, binaryMatch: true };
      }
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }

    if (size === 0) {
      return { counts, binaryMatch: false };
    }
  }
}

const file = process.argv[2] || "-";
if (file !== "-" && !isReadable(file)) {
  fail(2, `summarize: cannot read ${file}`);
}

const inputName = file === "-" ? "(standard input)" : file;
let result: ReturnType<typeof countLevels>;
try {
  result = countLevels(file === "-" ? 0 : openSync(file, "r"));
} catch (error) {
  const reason = errorCode(error) === "EISDIR" ? "Is a directory" : (error as Error).message;
  fail(2, `grep: ${inputName}: ${reason}`);
}

const { counts, binaryMatch } = result;
if (binaryMatch) {
  console.error(`grep: ${inputName}: binary file matches`);
}
if (counts.size === 0) {
  // With no matching line at all, `set -e` ended the bash script before its
  // "no log lines" message, so only the binary case ever printed it.
  fail(1, binaryMatch ? "summarize: no log lines" : undefined);
}

const report = [...counts]
  .sort(([a, countA], [b, countB]) => countB - countA || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");
try {
  writeFileSync(1, report);
} catch (error) {
  if (errorCode(error) === "EPIPE") {
    process.exit(141); // what a shell reports for bash's death by SIGPIPE
  }
  fail(1, `summarize: ${(error as Error).message}`);
}
