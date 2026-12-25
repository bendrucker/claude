// Spend per category from a bank export: date,amount,category with a header row.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: report <export.csv>");
  process.exit(1);
}
try {
  accessSync(file, constants.R_OK);
} catch {
  console.error(`report: cannot read ${file}`);
  process.exit(2);
}
// A directory reports as an empty export, so one in the inbox does not stop the nightly run.
const isDirectory = statSync(file).isDirectory();
if (isDirectory) console.error(`tail: error reading '${file}': Is a directory`);
// latin1 maps each byte to one character, so category bytes pass through unchanged.
const rows = (isDirectory ? "" : readFileSync(file, "latin1"))
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}

// awk's string-to-number rule: the leading numeric part counts, anything else is 0.
const amount = (text: string) => Number(/^\s*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(text)?.[0] ?? 0);

// printf rounds an exact tie to the even digit, where toFixed rounds it away from zero.
const money = (value: number) => {
  const fixed = value.toFixed(2);
  const tie = Number.isInteger(value * 8) && !Number.isInteger(value * 4);
  return tie && Number(fixed.at(-1)) % 2 === 1 ? (value - Math.sign(value) * 0.005).toFixed(2) : fixed;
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
// Line order follows the locale's collation, which the system sort applies.
const sorted = Bun.spawnSync(["sort"], { stdin: Buffer.from(lines.join(""), "latin1"), stderr: "inherit" });
process.stdout.write(sorted.stdout);
process.exitCode = sorted.exitCode;
