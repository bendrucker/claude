// Spend per category from a bank export: date,amount,category with a header row.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.sh <export.csv>");
  process.exit(1);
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
// awk's string-to-number rule: take the leading numeric prefix, otherwise 0.
const amount = (text: string) =>
  Number(text.match(/^[ \t]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/)?.[1] ?? 0);
// awk's %.2f rounds an exact tie (an odd multiple of 1/8) to even; toFixed rounds it away from zero.
const money = (sum: number) => {
  if (!Number.isInteger(sum * 8) || Number.isInteger(sum * 4)) return sum.toFixed(2);
  const low = Math.floor(sum * 100);
  return ((low % 2 === 0 ? low : low + 1) / 100).toFixed(2);
};
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${money(sum).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
