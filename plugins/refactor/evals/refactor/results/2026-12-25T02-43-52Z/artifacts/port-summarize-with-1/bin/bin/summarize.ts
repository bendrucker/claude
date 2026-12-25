#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. A NUL byte makes the input "binary" from the start of
// the block that holds it: later matches are reported but not counted.
const BLOCK = 96 * 1024;

const file = process.argv[2] || "-";

function fail(message: string, code: number): never {
  writeSync(2, message + "\n");
  process.exit(code);
}

if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}

const name = file === "-" ? "(standard input)" : file;
const counts = new Map<string, number>();
let binary = false;
let binaryMatch = false;

function tally(text: string) {
  // latin1 keeps one character per byte, so invalid UTF-8 passes through.
  for (const line of text.split(binary ? /[\n\0]/ : "\n")) {
    const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
    if (level === undefined) continue;
    if (binary) binaryMatch = true;
    else counts.set(level, (counts.get(level) ?? 0) + 1);
  }
}

// Fill the block before returning: a single read may come back short.
function readBlock(fd: number, block: Buffer): number {
  let size = 0;
  while (size < block.length) {
    try {
      const n = readSync(fd, block, size, block.length - size, null);
      if (n === 0) break;
      size += n;
    } catch (error) {
      // A non-blocking stdin has no data yet.
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
      Bun.sleepSync(10);
    }
  }
  return size;
}

try {
  const fd = file === "-" ? 0 : openSync(file, "r");
  const block = Buffer.alloc(BLOCK);
  let partial = "";
  let size: number;
  while (!binaryMatch && (size = readBlock(fd, block)) > 0) {
    const chunk = block.subarray(0, size);
    binary ||= chunk.includes(0);
    const text = chunk.toString("latin1");
    const end = text.lastIndexOf("\n");
    if (end === -1) {
      partial += text;
    } else {
      tally(partial + text.slice(0, end));
      partial = text.slice(end + 1);
    }
  }
  tally(partial);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

if (binaryMatch) writeSync(2, `grep: ${name}: binary file matches\n`);

if (counts.size === 0) {
  // No match at all exits silently. The message appears only when every match
  // was in the binary part of the input.
  if (binaryMatch) fail("summarize: no log lines", 1);
  process.exit(1);
}

const sorted = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
process.stdout.write(sorted.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
