import { readFileSync } from "node:fs";

/** Read a rates table (`CODE rate` per line) into a map keyed by currency code. */
export function loadRates(path: string): Map<string, number> {
  let table: string;
  try {
    table = readFileSync(path, "utf8");
  } catch {
    console.error(`fx: cannot read ${path}`);
    process.exit(2);
  }
  const rates = new Map<string, number>();
  for (const line of table.split("\n")) {
    const [code, rate] = line.trim().split(/\s+/);
    if (code && rate) rates.set(code.toUpperCase(), Number(rate));
  }
  return rates;
}
