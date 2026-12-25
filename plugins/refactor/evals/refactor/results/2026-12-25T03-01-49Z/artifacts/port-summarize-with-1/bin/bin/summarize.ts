#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, openSync, readSync } from "node:fs";

// GNU grep's read size. It decides how much is counted before a NUL byte.
const BLOCK = 96 * 1024;
const LEVEL = /^\[([A-Z]+)\]/;

function fail(message: string, code: number): never {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

function read(fd: number, buffer: Buffer): number {
  for (;;) {
    try {
      return readSync(fd, buffer);
    } catch (error) {
      // A non-blocking stdin with nothing to read yet.
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
      Bun.sleepSync(10);
    }
  }
}

const file = process.argv[2] || "-";
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    fail(`summarize: cannot read ${file}`, 2);
  }
}
const name = file === "-" ? "(standard input)" : file;

const counts = new Map<string, number>();
// A NUL byte marks the input as binary, as in grep: nothing from that block on
// is counted, and a later match is only reported.
let binary = false;
let binaryMatch = false;

function scan(text: string) {
  for (const line of text.split("\n")) {
    const level = LEVEL.exec(line)?.[1];
    if (level === undefined) continue;
    if (binary) binaryMatch = true;
    else counts.set(level, (counts.get(level) ?? 0) + 1);
  }
}

try {
  const fd = file === "-" ? 0 : openSync(file, "r");
  const buffer = Buffer.alloc(BLOCK);
  let partial = "";
  for (let size; (size = read(fd, buffer)) > 0; ) {
    // latin1 maps bytes one to one, so invalid UTF-8 and a BOM stay as they are.
    let text = partial + buffer.toString("latin1", 0, size);
    binary ||= text.includes("\0");
    if (binary) text = text.replaceAll("\0", "\n");
    const end = text.lastIndexOf("\n") + 1;
    scan(text.slice(0, end));
    partial = text.slice(end);
  }
  scan(partial);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
}

if (binaryMatch) process.stderr.write(`grep: ${name}: binary file matches\n`);

// No match at all exits silently. The message is only for a binary input whose
// matches were all withheld.
if (counts.size === 0) {
  if (binaryMatch) fail("summarize: no log lines", 1);
  process.exit(1);
}

const sorted = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
for (const [level, count] of sorted) {
  process.stdout.write(`${String(count).padStart(7)} ${level}\n`);
}
