// Spend per category from a bank export: date,amount,category with a header row.
// Output matches legacy/report.sh, which ran the rows through gawk and sort.
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}

// gawk counts characters in a UTF-8 locale and bytes otherwise, which changes the padding.
const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || "";
const encoding = /utf-?8/i.test(locale) ? "utf8" : "latin1";

let text = "";
try {
  text = readFileSync(file, encoding);
} catch (error) {
  // A directory counts as an export with no rows.
  if ((error as NodeJS.ErrnoException).code !== "EISDIR") {
    console.error(`report: cannot read ${file}`);
    process.exit(2);
  }
}

// awk reads the leading decimal number of a field, and 0 when there is none.
const amount = (field: string) => Number(/^[ \t\n\v\f]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field)?.[1] ?? 0);

// printf rounds an exact half to even, where toFixed rounds it away from zero.
const money = (value: number) => {
  const eighths = value * 8;
  if (!Number.isInteger(eighths) || eighths % 2 === 0) return value.toFixed(2);
  const below = Math.floor(Math.abs(value) * 100);
  return ((Math.sign(value) * (below + (below % 2))) / 100).toFixed(2);
};

const rows = text
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const pad = (category: string) => category + " ".repeat(Math.max(0, 12 - [...category].length));
const lines = [...sums].map(([category, sum]) => `${pad(category)} ${money(sum).padStart(10)}\r\n`);
// The system sort keeps the locale's collation order.
const sorted = Bun.spawnSync(["sort"], { stdin: Buffer.from(lines.join(""), encoding), stderr: "inherit" });
process.stdout.write(sorted.stdout);
process.exitCode = sorted.exitCode;
