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

const name = file === "-" ? "(standard input)" : file;
const counts = new Map<string, number>();
// As with grep, a NUL byte makes the input binary from that chunk on:
// later matches are reported on stderr but not counted.
let binary = false;
let binaryMatch = false;

function tally(line: string) {
  const level = /^\[([A-Z]+)\]/.exec(line)?.[1];
  if (!level) return;
  if (binary) binaryMatch = true;
  else counts.set(level, (counts.get(level) ?? 0) + 1);
}

try {
  const fd = file === "-" ? 0 : openSync(file, "r");
  const buffer = Buffer.alloc(96 * 1024); // grep's read size
  let partial = "";
  let length: number;
  while ((length = readSync(fd, buffer)) > 0) {
    const chunk = buffer.subarray(0, length);
    binary ||= chunk.includes(0);
    // latin1 keeps one character per byte, so a BOM or invalid UTF-8 is left as is.
    const lines = (partial + chunk.toString("latin1")).split(binary ? /[\n\0]/ : "\n");
    partial = lines.pop()!;
    lines.forEach(tally);
  }
  tally(partial);
} catch (error) {
  const { code, message } = error as NodeJS.ErrnoException;
  console.error(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`);
  process.exit(2);
}

if (binaryMatch) console.error(`grep: ${name}: binary file matches`);

if (counts.size === 0) {
  // No match at all exits 1 silently; the message only follows a binary match.
  if (binaryMatch) console.error("summarize: no log lines");
  process.exitCode = 1;
} else {
  const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  for (const [level, count] of rows) {
    process.stdout.write(`${String(count).padStart(7)} ${level}\n`);
  }
}
