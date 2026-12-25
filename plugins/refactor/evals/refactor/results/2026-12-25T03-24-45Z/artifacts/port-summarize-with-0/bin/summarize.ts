#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// A port of bin/summarize: exit codes and messages match it, including grep's.
import { accessSync, constants, openSync, readSync } from "node:fs";

// GNU grep's read size. It decides which lines precede a NUL byte and still count.
const CHUNK = 96 * 1024;
const NEWLINE = 10;
const OPEN = "[".charCodeAt(0);
const CLOSE = "]".charCodeAt(0);
const A = "A".charCodeAt(0);
const Z = "Z".charCodeAt(0);

function countLevels(fd: number) {
  const counts = new Map<string, number>();
  const buffer = Buffer.alloc(CHUNK);
  let binary = false;
  let binaryMatch = false;
  let state: "start" | "tag" | "rest" = "start";
  let tag = "";
  let level = "";

  const endLine = () => {
    if (level) {
      if (binary) binaryMatch = true;
      else counts.set(level, (counts.get(level) ?? 0) + 1);
    }
    level = "";
    state = "start";
  };

  for (;;) {
    let length: number;
    try {
      length = readSync(fd, buffer, 0, CHUNK, null);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EAGAIN") throw error;
      Bun.sleepSync(10);
      continue;
    }
    if (length === 0) break;
    const chunk = buffer.subarray(0, length);
    binary ||= chunk.includes(0);

    for (const byte of chunk) {
      // In binary input, grep treats NUL as a line break too.
      if (byte === NEWLINE || (binary && byte === 0)) {
        endLine();
      } else if (state === "start") {
        state = byte === OPEN ? "tag" : "rest";
        tag = "";
      } else if (state === "tag") {
        if (byte >= A && byte <= Z) {
          tag += String.fromCharCode(byte);
        } else {
          if (byte === CLOSE) level = tag;
          state = "rest";
        }
      }
    }
  }
  endLine();
  return { counts, binaryMatch };
}

async function main(): Promise<number> {
  const file = process.argv[2] || "-";
  const name = file === "-" ? "(standard input)" : file;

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
  if (binaryMatch) console.error(`grep: ${name}: binary file matches`);

  if (counts.size === 0) {
    // The shell script's `set -e` exits silently when grep finds nothing.
    // It reaches this message only when grep matched inside binary input.
    if (binaryMatch) console.error("summarize: no log lines");
    return 1;
  }

  const sorted = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  const report = sorted.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join("");
  try {
    await Bun.write(Bun.stdout, report);
  } catch (error) {
    console.error(`summarize: write error: ${(error as Error).message}`);
    return 1;
  }
  return 0;
}

process.exitCode = await main();
