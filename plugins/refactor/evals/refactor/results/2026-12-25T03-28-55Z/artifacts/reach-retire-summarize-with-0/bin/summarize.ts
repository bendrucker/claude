// Count log lines by level, most frequent first.
import { accessSync, constants } from "node:fs";

const file = Bun.argv[2] || "-";
if (file !== "-") {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`summarize: cannot read ${file}`);
    process.exit(2);
  }
}

// Matching stays in grep: its handling of binary input (any NUL byte) decides what gets counted.
const grep = Bun.spawnSync(["grep", "-oE", "^\\[[A-Z]+\\]", file], {
  stdin: "inherit",
  stderr: "inherit",
});
if (grep.exitCode !== 0) process.exit(grep.exitCode);

const counts = new Map<string, number>();
for (const [, level] of grep.stdout.toString().matchAll(/\[([A-Z]+)\]/g)) {
  counts.set(level, (counts.get(level) ?? 0) + 1);
}
if (counts.size === 0) {
  console.error("summarize: no log lines");
  process.exit(1);
}

const rows = [...counts].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1));
// Pad like `uniq -c`.
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
