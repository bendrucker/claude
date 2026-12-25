// Spend per category from a bank export: date,amount,category with a header row.
import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}

// latin1 keeps one character per byte, so exports in any encoding pass through unchanged.
let text = "";
try {
  if (!statSync(file).isDirectory()) text = await readFile(file, "latin1");
} catch {
  console.error(`report: cannot read ${file}`);
  process.exit(2);
}
const rows = text
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}

// As awk reads a number: the leading numeric part, or 0 if there is none.
const amount = (field: string) => Number(field.match(/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/)?.[0] ?? 0);

// As printf "%.2f": an exact tie rounds to even, where toFixed rounds away from zero.
const money = (sum: number) => {
  const tie = Number.isInteger(sum * 8) && !Number.isInteger(sum * 4);
  const down = Math.trunc(sum * 100);
  return tie && down % 2 === 0 ? (down / 100).toFixed(2) : sum.toFixed(2);
};

// awk pads by characters in a UTF-8 locale and by bytes otherwise.
const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || "";
const utf8 = /utf-?8/i.test(locale);
const width = (s: string) => (utf8 ? Buffer.from(s, "latin1").toString("utf8").length : s.length);

const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const lines = [...sums].map(
  ([category, sum]) => `${category}${" ".repeat(Math.max(0, 12 - width(category)))} ${money(sum).padStart(10)}\r\n`,
);
// Line order follows the locale's collation, so use the same sort(1) the shell script did.
const sorted = Bun.spawnSync(["sort"], { stdin: Buffer.from(lines.join(""), "latin1"), stderr: "inherit" });
if (!sorted.success) process.exit(sorted.exitCode || 1);
process.stdout.write(sorted.stdout);
