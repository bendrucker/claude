#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync } from "node:fs";

const file = process.argv[2] || "-";

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

const counts = new Map<string, number>();
// As in grep, a NUL byte makes the input binary: from the read block that holds
// it onward, matches are reported but not counted, and NUL also ends a line.
let binary = false;
let binaryMatch = false;

function count(line: string) {
  const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
  if (!level) return;
  if (binary) binaryMatch = true;
  else counts.set(level, (counts.get(level) ?? 0) + 1);
}

const name = file === "-" ? "(standard input)" : file;
try {
  const fd = file === "-" ? 0 : openSync(file, "r");
  const block = Buffer.alloc(96 * 1024); // grep's read size
  let rest = "";
  for (;;) {
    let size: number;
    try {
      size = readSync(fd, block);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
      Bun.sleepSync(10); // non-blocking stdin with nothing to read yet
      continue;
    }
    if (size === 0) break;
    // latin1 maps each byte to one character, so invalid UTF-8 passes through
    const text = block.toString("latin1", 0, size);
    binary ||= text.includes("\0");
    const lines = (rest + text).split(binary ? /[\n\0]/ : "\n");
    rest = lines.pop()!;
    lines.forEach(count);
  }
  count(rest);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  console.error(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`);
  process.exit(2);
}

if (binaryMatch) console.error(`grep: ${name}: binary file matches`);

if (counts.size === 0) {
  // The bash version printed "no log lines" only for binary input. With no
  // match at all, `set -e` ended it silently.
  if (binaryMatch) console.error("summarize: no log lines");
  process.exitCode = 1;
} else {
  const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  for (const [level, n] of rows) process.stdout.write(`${String(n).padStart(7)} ${level}\n`);
}
