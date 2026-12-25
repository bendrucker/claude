// Spend per category from a bank export: date,amount,category with a header row.
// Exit status: 0 for a report (including "no rows"), 1 for bad usage, 2 for an unreadable export.

/** Read an amount the way awk does: the leading decimal number, or 0 if there is none. */
const parseAmount = (field: string) =>
  Number(/^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(field)?.[0] ?? 0);

/** Format like printf's %.2f. toFixed differs on exact ties (rounds up, not to even) and from 1e21 (exponent). */
const formatAmount = (sum: number) => {
  if (Math.abs(sum) >= 1e21 && Number.isFinite(sum)) return `${BigInt(sum)}.00`;
  // A double sits exactly halfway between two cents only at odd multiples of 1/8.
  const isTie = Math.abs(sum * 8) % 2 === 1;
  return (isTie ? (2 * Math.round(sum * 50)) / 100 : sum).toFixed(2);
};

const file = process.argv[2];
if (!file) {
  console.error("usage: report.ts <export.csv>");
  process.exit(1);
}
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
  sums.set(fields[2], (sums.get(fields[2]) ?? 0) + parseAmount(fields[1]));
}
const lines = [...sums].map(([category, sum]) => `${category.padEnd(12)} ${formatAmount(sum).padStart(10)}\r\n`);
process.stdout.write(lines.sort().join(""));
