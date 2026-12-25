// Spend per category from a bank export: date,amount,category with a header row.

// Read an amount the way awk does: the leading number counts and anything else is 0.
const amount = (field: string) => Number(field.match(/^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/)?.[1] ?? 0);

// Format like printf %.2f, which rounds an exact tie to even where toFixed rounds it away from zero.
// Only odd multiples of 1/8 are exact ties at two decimals.
const money = (sum: number) => {
  if (Math.abs(sum * 8) % 2 !== 1) return sum.toFixed(2);
  const below = Math.floor(Math.abs(sum) * 100);
  return ((Math.sign(sum) * (below + (below % 2))) / 100).toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}
const text = await Bun.file(file).text().catch(() => null);
if (text === null) {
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
const sums = new Map<string, number>();
for (const row of rows) {
  const fields = row.split(",");
  if (fields.length !== 3) continue;
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + amount(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${money(sum).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
