// Spend per category from a bank export: date,amount,category with a header row.
// Matches legacy/report.sh, including what it inherits from awk, printf and sort.
import { readFileSync, statSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}

// latin1 maps each byte to one character, so category bytes pass through unchanged.
function read(path: string): string {
  try {
    // The shell version reports "no rows" for a directory.
    return statSync(path).isDirectory() ? "" : readFileSync(path, "latin1");
  } catch {
    console.error(`report: cannot read ${path}`);
    process.exit(2);
  }
}

// awk reads the leading decimal number of a field and treats anything else as 0.
const amount = (field: string) => Number(/^[ \t]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field)?.[1] ?? 0);

// printf rounds an exact half to even, where toFixed rounds it away from zero.
// A double is exactly halfway between two cents only if it is an odd number of eighths.
const money = (sum: number) => {
  if (Math.abs((sum * 8) % 2) !== 1) return sum.toFixed(2);
  const below = Math.floor(sum * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
};

// awk pads by characters in a UTF-8 locale and by bytes otherwise.
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || "");
const pad = (category: string) => {
  const width = utf8 ? [...Buffer.from(category, "latin1").toString("utf8")].length : category.length;
  return category + " ".repeat(Math.max(0, 12 - width));
};

const rows = read(file)
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
} else {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const fields = row.split(",");
    if (fields.length !== 3) continue;
    sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
  }
  const lines = [...sums].map(([category, sum]) => `${pad(category)} ${money(sum).padStart(10)}\r\n`);
  // Line order follows the locale's collation, so leave it to the same sort the shell version uses.
  const sorted = Bun.spawnSync(["sort"], { stdin: Buffer.from(lines.join(""), "latin1") });
  if (!sorted.success) throw new Error("report: sort failed");
  process.stdout.write(sorted.stdout);
}
