// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
//
// Port of bin/export.sh, which ran awk and sort in the C locale. Text is handled as latin1, one
// character per byte, so any input encoding passes through unchanged and sorts in byte order.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` separates rows with a tab. */
function expandEscapes(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g, (_: string, octal: string | undefined, hex: string | undefined, char: string) => {
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char] ?? char;
  });
}

/** Cents in an amount field, rounded half away from zero. Text after a leading number is ignored. */
function toCents(amount: string): number {
  const match = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([^]*)$/.exec(amount);
  const value = match ? Number(match[1]) : 0;
  // awk compares a field that is not entirely a number with 0 as text, not by value.
  const numeric = match !== null && /^[ \t\n\v\f\r]*$/.test(match[2]);
  const negative = numeric ? value < 0 : amount < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The report for a ledger: a header, then one line per payee. Rows without three fields are skipped. */
export function exportTotals(csv: string, { sep = ",", currency = "" }: { sep?: string; currency?: string } = {}): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  const style = { sep: expandEscapes(sep), currency: expandEscapes(currency) };
  // Output lines are sorted, not payees: "Al Smith," comes before "Al,", and a newline in the style splits a row.
  const rows = [...cents].flatMap(([payee, total]) => formatTotal(payee, total, style).split("\n")).sort();
  // The header takes the separator as typed, escapes included.
  return [`payee${sep}total`, ...rows].map((line) => `${line}\n`).join("");
}

/** The report for a command line as latin1 text, or undefined after reporting an error. */
function main(argv: string[]): string | undefined {
  // An option missing its value swallows END, which no real argument can equal.
  const END = "\0";
  const { args, flags: options } = flags([...argv, END], ["sep", "currency"]);
  if (args.pop() !== END) {
    console.error(`export: ${argv.at(-1)} needs a value`);
    return undefined;
  }
  const file = args.at(-1) ?? "";
  let csv: string;
  try {
    csv = readFileSync(file, "latin1");
  } catch {
    console.error(`export: cannot read ${file}`);
    return undefined;
  }
  const bytes = (value: string) => Buffer.from(value, "utf8").toString("latin1");
  return exportTotals(csv, { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") });
}

if (import.meta.main) {
  const report = main(process.argv.slice(2));
  if (report === undefined) process.exitCode = 1;
  else process.stdout.write(Buffer.from(report, "latin1"));
}
