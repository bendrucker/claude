#!/usr/bin/env bun
// Count log lines by level, most frequent first.
import { openSync, writeFileSync } from "node:fs";

const file = process.argv[2] || "-";

// The file is opened here because grep does not inherit descriptors above 2,
// so it could not open a <(...) path itself.
let input: number | "inherit" = "inherit";
if (file !== "-") {
  try {
    input = openSync(file, "r");
  } catch {
    console.error(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

// Matching stays in grep: on input with NUL bytes it suppresses some or all
// matches and warns on stderr, and the counts have to agree with that.
const grep = Bun.spawn(["grep", `--label=${file === "-" ? "(standard input)" : file}`, "-oE", "^\\[[A-Z]+\\]", "-"], {
  stdin: input,
  stdout: "pipe",
  stderr: "inherit",
});
const [matches, status] = await Promise.all([new Response(grep.stdout).text(), grep.exited]);

// No match (1) and read errors (2) exit with grep's status and add no message.
if (status !== 0) process.exit(status);

const counts = new Map<string, number>();
for (const match of matches.split("\n")) {
  if (match === "") continue;
  const level = match.slice(1, -1);
  counts.set(level, (counts.get(level) ?? 0) + 1);
}

// Reached when grep succeeds but prints nothing, as it does for binary input.
if (counts.size === 0) {
  console.error("summarize: no log lines");
  process.exit(1);
}

const report = [...counts]
  .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  .map(([level, count]) => `${String(count).padStart(7)} ${level}\n`)
  .join("");
writeFileSync(1, report);
