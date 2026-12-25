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

// grep rather than a JS regex: /^/m also matches after \r and U+2028, text() drops a BOM,
// and grep stops counting at binary data.
const grep = Bun.spawnSync(["grep", "-oE", "^\\[[A-Z]+\\]", file], { stdin: "inherit", stderr: "inherit" });
if (grep.exitCode !== 0) process.exit(grep.exitCode);

const counts = new Map<string, number>();
for (const m of grep.stdout.toString().matchAll(/[A-Z]+/g)) counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
if (counts.size === 0) {
  console.error("summarize: no log lines");
  process.exit(1);
}
const rows = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
for (const [level, n] of rows) console.log(`${String(n).padStart(7)} ${level}`);
