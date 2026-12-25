#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, createReadStream } from "node:fs";

// Port of bin/summarize, which used `grep -oE '^\[[A-Z]+\]'`. Once grep sees a
// NUL byte it stops printing matches, from the start of the 96 KiB block that
// holds the NUL, and reports "binary file matches" if any further line matches.
const BLOCK = 96 * 1024;

type Counts = Map<string, number>;

const add = (counts: Counts, level: string, n = 1) =>
  counts.set(level, (counts.get(level) ?? 0) + n);

async function scan(input: AsyncIterable<Buffer>) {
  const printed: Counts = new Map();
  const pending: Counts = new Map(); // matched lines in the current block
  let suppressed = false; // a line matched at or after the NUL's block
  let binary = false;
  let offset = 0;
  let prefix: string | null = ""; // null once this line's start is decided
  let level: string | undefined;

  const endLine = () => {
    if (level !== undefined) add(pending, level);
    prefix = "";
    level = undefined;
  };
  const endBlock = () => {
    if (!binary) for (const [name, n] of pending) add(printed, name, n);
    else if (pending.size > 0) suppressed = true;
    pending.clear();
  };

  for await (const chunk of input) {
    for (const byte of chunk) {
      if (byte === 0) {
        binary = true;
        endLine(); // grep treats NUL as a line break in binary input
      } else if (byte === 0x0a) {
        endLine();
      } else if (prefix !== null) {
        const char = String.fromCharCode(byte);
        if (prefix === "") {
          prefix = char === "[" ? char : null;
        } else if (char >= "A" && char <= "Z") {
          prefix += char;
        } else {
          if (char === "]" && prefix.length > 1) level = prefix.slice(1);
          prefix = null;
        }
      }
      if (++offset % BLOCK === 0) endBlock();
    }
  }
  endLine(); // the last line may have no newline
  endBlock();
  return { printed, suppressed };
}

function fail(message: string, code: number) {
  process.stderr.write(`${message}\n`);
  process.exitCode = code;
}

async function main() {
  const file = process.argv[2] || "-";
  const stdin = file === "-";
  const name = stdin ? "(standard input)" : file;

  if (!stdin) {
    try {
      accessSync(file, constants.R_OK);
    } catch {
      return fail(`summarize: cannot read ${file}`, 2);
    }
  }

  let result;
  try {
    result = await scan(stdin ? process.stdin : createReadStream(file));
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    return fail(`grep: ${name}: ${code === "EISDIR" ? "Is a directory" : message}`, 2);
  }

  const { printed, suppressed } = result;
  if (suppressed) process.stderr.write(`grep: ${name}: binary file matches\n`);

  if (printed.size === 0) {
    // With no match at all, the original exited 1 silently: pipefail and set -e
    // stopped it before it could print its "no log lines" message.
    if (!suppressed) process.exitCode = 1;
    else fail("summarize: no log lines", 1);
    return;
  }

  const rows = [...printed].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  process.stdout.write(rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""));
}

process.stdout.on("error", (error: NodeJS.ErrnoException) => {
  // A closed pipe killed the original with SIGPIPE, which a shell reports as 141.
  if (error.code === "EPIPE") process.exitCode = 141;
  else fail(`summarize: write error: ${error.message}`, 1);
});

await main();
