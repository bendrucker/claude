// Spend per category from a bank export: date,amount,category with a header row.
const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}

// Amounts parse as awk reads them: the leading decimal number, or 0 when there is none.
const amount = (field: string) => Number(field.match(/^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/i)?.[1] ?? 0);

// printf rounds an exact half cent to the even cent; toFixed rounds it away from zero.
// Only odd multiples of 1/8 are exact half cents in binary.
const money = (value: number) => {
  const halfCent = Math.abs(value * 8) % 2 === 1;
  return (halfCent ? (2 * Math.round(value * 50)) / 100 : value).toFixed(2);
};

const text = await Bun.file(file)
  .text()
  .catch(() => {
    console.error(`report: cannot read ${file}`);
    process.exit(2);
  });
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
