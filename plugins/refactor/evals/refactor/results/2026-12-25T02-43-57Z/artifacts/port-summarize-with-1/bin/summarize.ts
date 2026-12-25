#!/usr/bin/env bun
// Count log lines by level, most frequent first.
// Port of bin/summarize; quirks of its grep pipeline are kept on purpose.
import { accessSync, constants, openSync, readSync } from "node:fs";

// GNU grep's read size. It decides which lines are counted before a NUL byte.
const CHUNK_BYTES = 96 * 1024;

// The C library's wording, which grep prints and Bun's messages differ from.
const READ_ERRORS: Record<string, string> = {
  EISDIR: "Is a directory",
  EIO: "Input/output error",
};

class ExitError extends Error {
  constructor(readonly code: number, message = "") {
    super(message);
  }
}

function countLevels(file: string): Map<string, number> {
  const name = file === "-" ? "(standard input)" : file;
  const counts = new Map<string, number>();
  const chunk = Buffer.alloc(CHUNK_BYTES);
  let partialLine = "";
  let binary = false;

  // Returns false once the rest of the input can be ignored.
  const scan = (text: string): boolean => {
    // Not /^/m, which also matches after a carriage return.
    for (const [, level] of text.matchAll(/(?<![^\n])\[([A-Z]+)\]/g)) {
      if (binary) {
        // Like grep, stop counting at the first match in binary data.
        console.error(`grep: ${name}: binary file matches`);
        if (counts.size === 0) throw new ExitError(1, "summarize: no log lines");
        return false;
      }
      counts.set(level!, (counts.get(level!) ?? 0) + 1);
    }
    return true;
  };

  try {
    const fd = file === "-" ? 0 : openSync(file, "r");
    for (let size; (size = readSync(fd, chunk, 0, CHUNK_BYTES, null)) > 0; ) {
      // latin1 maps bytes one to one, so invalid UTF-8 cannot affect matching.
      let text = chunk.toString("latin1", 0, size);
      binary ||= text.includes("\0");
      if (binary) text = text.replaceAll("\0", "\n");

      const end = text.lastIndexOf("\n") + 1;
      if (end === 0) {
        partialLine += text;
        continue;
      }
      if (!scan(partialLine + text.slice(0, end))) return counts;
      partialLine = text.slice(end);
    }
  } catch (error) {
    if (error instanceof ExitError) throw error;
    const { code, message } = error as NodeJS.ErrnoException;
    if (code === undefined) throw error;
    throw new ExitError(2, `grep: ${name}: ${READ_ERRORS[code] ?? message}`);
  }
  scan(partialLine);
  return counts;
}

function summarize(file: string): string {
  if (file !== "-") {
    try {
      accessSync(file, constants.R_OK);
    } catch {
      throw new ExitError(2, `summarize: cannot read ${file}`);
    }
  }
  const counts = countLevels(file);
  // Silent: with no matching line, bin/summarize exits before its own message.
  if (counts.size === 0) throw new ExitError(1);
  return [...counts]
    .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
    .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
    .join("");
}

try {
  process.stdout.write(summarize(process.argv[2] || "-"));
} catch (error) {
  if (!(error instanceof ExitError)) throw error;
  if (error.message) console.error(error.message);
  process.exitCode = error.code;
}
