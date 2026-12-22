// Spend per category from a bank export: date,amount,category with a header row.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}
let text: string;
try {
  text = await Bun.file(file).text();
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
// awk's string-to-number: the longest leading decimal prefix, or 0 ("12abc" -> 12, "$5" -> 0).
const awkNumber = (s: string) => {
  const m = /^[ \t\n]*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s);
  return m ? parseFloat(m[0].trim()) : 0;
};
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + awkNumber(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${sum.toFixed(2).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
