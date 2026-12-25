#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { accessSync, constants, createReadStream } from "node:fs";

// Matches `grep`, which the bash version used: input is read in blocks of this
// size, and from the first block holding a NUL byte onward it is "binary".
// Matches there are reported on stderr but not counted, and NUL ends a line.
const BLOCK = 96 * 1024;
const LEVEL = /^\[([A-Z]+)\]/;
const READ_ERRORS: Record<string, string> = {
  EISDIR: "Is a directory",
  EIO: "Input/output error",
  ENXIO: "No such device or address",
};

async function* blocks(input: AsyncIterable<Buffer>) {
  let held = Buffer.alloc(0);
  for await (const chunk of input) {
    held = Buffer.concat([held, chunk]);
    while (held.length >= BLOCK) {
      yield held.subarray(0, BLOCK);
      held = held.subarray(BLOCK);
    }
  }
  if (held.length > 0) yield held;
}

async function scan(input: AsyncIterable<Buffer>) {
  const counts = new Map<string, number>();
  let binary = false;
  let binaryMatch = false;
  let partial = "";

  const take = (line: string) => {
    const level = LEVEL.exec(line)?.[1];
    if (level === undefined) return;
    if (binary) binaryMatch = true;
    else counts.set(level, (counts.get(level) ?? 0) + 1);
  };

  for await (const block of blocks(input)) {
    binary ||= block.includes(0);
    // latin1 maps bytes one to one, so invalid UTF-8 and BOMs pass through as is.
    let text = partial + block.toString("latin1");
    if (binary) text = text.replaceAll("\0", "\n");
    const lines = text.split("\n");
    partial = lines.pop() ?? "";
    lines.forEach(take);
  }
  take(partial);

  return { counts, binaryMatch };
}

async function main(file: string) {
  if (file !== "-") {
    try {
      accessSync(file, constants.R_OK);
    } catch {
      console.error(`summarize: cannot read ${file}`);
      return 2;
    }
  }
  const name = file === "-" ? "(standard input)" : file;

  let result;
  try {
    result = await scan(file === "-" ? process.stdin : createReadStream(file));
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    console.error(`grep: ${name}: ${READ_ERRORS[code ?? ""] ?? message}`);
    return 2;
  }

  const { counts, binaryMatch } = result;
  if (binaryMatch) console.error(`grep: ${name}: binary file matches`);
  if (counts.size === 0) {
    // Input with no matches at all exits silently, as the bash version did.
    if (binaryMatch) console.error("summarize: no log lines");
    return 1;
  }

  const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
  process.stdout.write(
    rows.map(([level, n]) => `${String(n).padStart(7)} ${level}\n`).join(""),
  );
  return 0;
}

// An empty or missing argument means stdin.
process.exitCode = await main(process.argv[2] || "-");
