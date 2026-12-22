// Spend per category from a bank export: date,amount,category with a header row.
import { readFileSync, statSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}
// latin1 maps each byte to one character, so categories in any encoding pass through unchanged.
let text: string;
try {
  if (statSync(file).isDirectory()) throw new Error("is a directory");
  text = readFileSync(file, "latin1");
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

// awk's reading of an amount: the leading decimal number, or 0 if there is none.
const amount = (field: string) => Number(/^[ \t]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field)?.[1] ?? 0);

// printf "%.2f" rounds an exact half to even, where toFixed rounds it away from zero.
const money = (value: number) => {
  const eighths = value * 8;
  if (!Number.isInteger(eighths) || eighths % 2 === 0) return value.toFixed(2);
  const below = Math.floor(value * 100);
  return ((below % 2 === 0 ? below : below + 1) / 100).toFixed(2);
};

// awk pads by characters in a UTF-8 locale and by bytes otherwise.
const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || "";
const utf8 = /utf-?8/i.test(locale);
const pad = (category: string) => {
  const width = utf8 ? [...Buffer.from(category, "latin1").toString("utf8")].length : category.length;
  return category + " ".repeat(Math.max(0, 12 - width));
};

const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${pad(category)} ${money(sum).padStart(10)}\r\n`);
// Line order follows the locale's collation, so leave it to sort(1).
const sorted = Bun.spawnSync(["sort"], { stdin: Buffer.from(lines.join(""), "latin1") });
if (!sorted.success) {
  console.error("report: sort failed");
  process.exit(1);
}
process.stdout.write(sorted.stdout);
