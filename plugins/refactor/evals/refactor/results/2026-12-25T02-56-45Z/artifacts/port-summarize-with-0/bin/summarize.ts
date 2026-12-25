#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync } from "node:fs";

// Matches grep's read size. A NUL byte makes its whole block, and everything
// after it, binary: matches there are reported on stderr but not counted.
const BLOCK = 96 * 1024;
const LEVEL = /^\[([A-Z]+)\]/;

const file = process.argv[2] || "-";
const name = file === "-" ? "(standard input)" : file;

function fillBlock(fd: number, block: Buffer): number {
  let size = 0;
  while (size < block.length) {
    try {
      const n = readSync(fd, block, size, block.length - size, null);
      if (n === 0) break;
      size += n;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
      Bun.sleepSync(10);
    }
  }
  return size;
}

function countLevels(fd: number) {
  const counts = new Map<string, number>();
  const block = Buffer.alloc(BLOCK);
  let partial: string[] = [];
  let binary = false;
  let size: number;

  do {
    size = fillBlock(fd, block);
    // latin1 keeps every byte as one character, so invalid UTF-8 is harmless.
    let text = block.toString("latin1", 0, size);
    binary ||= text.includes("\0");
    if (binary) text = text.replaceAll("\0", "\n");

    const lines = text.split("\n");
    const rest = lines.pop()!;
    if (lines.length > 0) {
      lines[0] = partial.join("") + lines[0];
      partial = [];
    }
    partial.push(rest);
    if (size === 0) lines.push(partial.join(""));

    for (const line of lines) {
      const level = LEVEL.exec(line)?.[1];
      if (level === undefined) continue;
      if (binary) return { counts, binaryMatch: true };
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
  } while (size > 0);

  return { counts, binaryMatch: false };
}

function main(): number {
  if (file !== "-") {
    try {
      accessSync(file, constants.R_OK);
    } catch {
      console.error(`summarize: cannot read ${file}`);
      return 2;
    }
  }

  let result: ReturnType<typeof countLevels>;
  try {
    result = countLevels(file === "-" ? 0 : openSync(file, "r"));
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`);
    return 2;
  }

  const { counts, binaryMatch } = result;
  // No match at all exits silently. "no log lines" is only for binary input.
  if (counts.size === 0 && !binaryMatch) return 1;
  if (binaryMatch) console.error(`grep: ${name}: binary file matches`);
  if (counts.size === 0) {
    console.error("summarize: no log lines");
    return 1;
  }

  const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  process.stdout.write(rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
  return 0;
}

process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  // 141 is what a shell reports for SIGPIPE, which Bun ignores.
  if (error.code === "EPIPE") process.exit(141);
  console.error(`summarize: write error: ${error.message}`);
  process.exit(1);
});

process.exitCode = main();
