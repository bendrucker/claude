#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. It decides which lines precede the first NUL byte.
const CHUNK_SIZE = 96 * 1024;

const file = process.argv[2] || "-";
const label = file === "-" ? "(standard input)" : file;

function fail(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}

/**
 * Tally the levels as `grep -oE '^\[[A-Z]+\]'` would report them. Like grep, treat
 * the input as binary from the first chunk holding a NUL: stop counting there, and
 * warn if anything after that point would have matched.
 */
function countLevels(fd: number): { counts: Map<string, number>; matched: boolean } {
  const counts = new Map<string, number>();
  const chunk = Buffer.allocUnsafe(CHUNK_SIZE);
  let rest = "";
  let binary = false;

  while (true) {
    const size = readSync(fd, chunk, 0, CHUNK_SIZE, null);
    // latin1 maps every byte to one character, so invalid UTF-8 is harmless.
    let text = rest + chunk.toString("latin1", 0, size);
    binary ||= text.includes("\0");
    if (binary) text = text.replaceAll("\0", "\n");

    // Hold back an incomplete last line until the rest of it arrives.
    const end = size === 0 ? text.length : text.lastIndexOf("\n") + 1;
    rest = text.slice(end);

    // Not /^.../m: in JavaScript that also matches after a carriage return.
    for (const [, level] of text.slice(0, end).matchAll(/(?:^|\n)\[([A-Z]+)\]/g)) {
      if (binary) {
        console.error(`grep: ${label}: binary file matches`);
        return { counts, matched: true };
      }
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    if (size === 0) return { counts, matched: counts.size > 0 };
  }
}

function open(): number {
  if (file === "-") return 0;
  try {
    accessSync(file, constants.R_OK);
    return openSync(file, "r");
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}

function summarize(fd: number) {
  try {
    return countLevels(fd);
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    fail(`grep: ${label}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
  }
}

const { counts, matched } = summarize(open());
// With no matching lines the exit is silent; the message is only for binary input.
if (!matched) process.exit(1);
if (counts.size === 0) fail("summarize: no log lines", 1);

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
const lines = rows.map(([level, count]) => `${String(count).padStart(7)} ${level}\n`);
// console.log would ignore a failed write and exit 0.
writeSync(1, lines.join(""));
