#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize; exit codes, stdout and stderr match the bash version.
import { accessSync, constants, openSync, readSync, writeSync } from "node:fs";

// GNU grep's read size. It decides how much of a log is counted before a NUL
// byte makes grep treat the rest as binary, so it is visible in the output.
const CHUNK_BYTES = 96 * 1024;

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}

function fail(message: string, exitCode: number): never {
  console.error(message);
  process.exit(exitCode);
}

/** Yields the input as latin1, which maps bytes to characters one to one. */
function* readChunks(fd: number): Generator<string> {
  const buffer = Buffer.alloc(CHUNK_BYTES);
  let length: number;
  while ((length = readSync(fd, buffer, 0, CHUNK_BYTES, null)) > 0) {
    yield buffer.toString("latin1", 0, length);
  }
}

/** Counts lines starting with `[LEVEL]`, with grep's handling of binary input. */
function countLevels(fd: number): { counts: Map<string, number>; binary: boolean } {
  const counts = new Map<string, number>();
  let sawNul = false;
  let partialLine = "";

  // Returns true once a match is found in binary data, where grep stops.
  function scan(lines: string): boolean {
    // Not `^` with the m flag: that also matches after \r.
    // Once in binary data, grep treats NUL as a line break too.
    const pattern = sawNul ? /(?:^|[\n\0])\[([A-Z]+)\]/g : /(?:^|\n)\[([A-Z]+)\]/g;
    for (const [, level] of lines.matchAll(pattern)) {
      if (sawNul) return true;
      counts.set(level!, (counts.get(level!) ?? 0) + 1);
    }
    return false;
  }

  for (const chunk of readChunks(fd)) {
    sawNul ||= chunk.includes("\0");
    const end = chunk.lastIndexOf("\n") + 1;
    if (end === 0) {
      partialLine += chunk;
      continue;
    }
    if (scan(partialLine + chunk.slice(0, end))) return { counts, binary: true };
    partialLine = chunk.slice(end);
  }
  return { binary: scan(partialLine), counts };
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
let result: ReturnType<typeof countLevels>;
try {
  result = countLevels(file === "-" ? 0 : openSync(file, "r"));
} catch (error) {
  const reason = errorCode(error) === "EISDIR" ? "Is a directory" : (error as Error).message;
  fail(`grep: ${name}: ${reason}`, 2);
}

const { counts, binary } = result;
if (binary) console.error(`grep: ${name}: binary file matches`);
if (counts.size === 0) {
  // The bash version only gets as far as its message when grep matched
  // something in binary data; with no match at all it exits 1 silently.
  if (binary) console.error("summarize: no log lines");
  process.exit(1);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
const report = rows.map(([level, count]) => `${String(count).padStart(7)} ${level}\n`).join("");
try {
  writeSync(1, report);
} catch (error) {
  // 141 is what a shell reports for the bash version dying of SIGPIPE.
  if (errorCode(error) === "EPIPE") process.exit(141);
  fail(`summarize: write error: ${(error as Error).message}`, 1);
}
