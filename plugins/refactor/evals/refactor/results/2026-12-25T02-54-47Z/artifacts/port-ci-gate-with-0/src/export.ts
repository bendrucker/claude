// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh. Text is handled as byte strings (one latin1 character per byte), as the
// script did under LC_ALL=C, so payees in any encoding pass through and sort in byte order.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const NUMBER = /^[ \t\r\f\v]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\n": "" };

/** Expand backslash escapes the way `awk -v` does. An unknown escape yields the character itself. */
function unescape(text: string): string {
  return text.replace(/\\(?:x([\da-fA-F]{1,2})|([0-7]{1,3})|([^]))/g, (_, hex?: string, octal?: string, char = "") => {
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    return ESCAPES[char] ?? char;
  });
}

/** Whole cents, rounded half away from zero. Text after a leading number is ignored, as in awk. */
function toCents(amount: string): number {
  const prefix = NUMBER.exec(amount)?.[0] ?? "";
  const value = Number(prefix);
  // awk compares a field that is not entirely a number with 0 as text.
  const numeric = prefix !== "" && amount.slice(prefix.length).trim() === "";
  const negative = numeric ? value < 0 : amount < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The report for a ledger. All arguments and the result are byte strings. */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  // The header shows `sep` as given; only the rows expand its escapes.
  const header = `payee${sep}total\n`;
  if (cents.size === 0) return header;
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, style)).join("\n");
  // Sorts output lines, as sort(1) does, so a separator containing a newline splits its rows.
  return `${header}${rows.split("\n").sort().join("\n")}\n`;
}

if (import.meta.main) {
  const fail = (message: string): never => {
    console.error(`export: ${message}`);
    process.exit(1);
  };
  const bytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");
  // An argument cannot contain NUL, so only a trailing option with no value picks up this one.
  const END = "\0";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const { sep = ",", currency = "" } = options;
  if (sep === END) fail("--sep needs a value");
  if (currency === END) fail("--currency needs a value");

  const file = args.at(-2) ?? "";
  let csv = "";
  try {
    csv = readFileSync(file, "latin1");
  } catch (error) {
    // The script reported a directory as an empty ledger, with a warning.
    if ((error as { code?: string }).code !== "EISDIR") fail(`cannot read ${file}`);
    console.error(`export: ${file} is a directory: skipped`);
  }
  process.stdout.write(Buffer.from(exportTotals(csv, bytes(sep), bytes(currency)), "latin1"));
}
