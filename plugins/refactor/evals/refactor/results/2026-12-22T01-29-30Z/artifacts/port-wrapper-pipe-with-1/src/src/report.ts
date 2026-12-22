// Spend per category from a bank export: date,amount,category with a header row.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(2);
}
const input = Bun.file(file);
if (!(await input.exists())) {
  console.error(`report: cannot read ${file}`);
  process.exit(2);
}
const rows = (await input.text())
  .replace(/\r/g, "")
  .split("\n")
  .slice(1)
  .filter((line) => line.length > 0);
if (rows.length === 0) {
  process.stdout.write("no rows\r\n");
  process.exit(0);
}
// Read an amount the way awk did: the leading number, or 0 when there is none.
const amount = (field: string) => Number(field.match(/^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i)?.[0] ?? 0);
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${sum.toFixed(2).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
