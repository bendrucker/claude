// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` separates with a tab. */
function unescape(text: string): string {
  return text.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g, (_, octal?: string, hex?: string, char = "") => {
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char] ?? char;
  });
}

/** Cents in an amount field, read as awk does: the leading number counts, and no number is 0. */
function toCents(field: string): number {
  const [prefix, digits] = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field) ?? ["", "0"];
  const value = Number(digits);
  // awk compares a field that is not wholly numeric with 0 as text, which picks the rounding direction.
  const numeric = prefix !== "" && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The report for a `date,payee,amount` CSV: a header, then one total per payee in sorted order. */
export function exportTotals(csv: string, { sep = ",", currency = "" }: TotalStyle = {}): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    totals.set(fields[1], (totals.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...totals].map(([payee, cents]) => `${formatTotal(payee, cents, style)}\n`).join("");
  // Whole lines are sorted, not payees, so the separator takes part in the order. The header keeps
  // the separator as typed: only the rows expand its escapes.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

function main(argv: string[]): Uint8Array {
  const { args, flags: style } = flags(argv, ["sep", "currency"]);
  const file = args.at(-1) ?? "";
  let csv: string;
  try {
    csv = readFileSync(file, "latin1");
  } catch {
    throw new Error(`cannot read ${file}`);
  }
  // One latin1 character per byte keeps payees in any encoding intact and sorts them in byte order.
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  const report = exportTotals(csv, { sep: bytes(style.sep ?? ","), currency: bytes(style.currency ?? "") });
  return Buffer.from(report, "latin1");
}

if (import.meta.main) {
  try {
    process.stdout.write(main(process.argv.slice(2)));
  } catch (error) {
    console.error(`export: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
