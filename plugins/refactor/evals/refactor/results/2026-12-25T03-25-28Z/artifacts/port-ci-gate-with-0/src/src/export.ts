// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i;
const BLANK = /^[ \t\n\v\f\r]*$/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/**
 * Amount field to cents, as awk reads it: the leading number counts and the rest is ignored.
 * A field that is not entirely a number has its sign decided by comparing it to "0" as text.
 */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0] ?? "";
  const amount = Number(prefix);
  const numeric = prefix !== "" && BLANK.test(field.slice(prefix.length));
  const negative = numeric ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` separates with a tab. */
function expandEscapes(text: string): string {
  return text.replace(/\\(?:([0-7]{1,3})|x([0-9a-f]{1,2})|([^]))/gi, (_match, octal?: string, hex?: string, char = "") => {
    if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex !== undefined) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char] ?? char;
  });
}

/**
 * The header and one total per payee, in code unit order. Rows without exactly three fields are
 * skipped. Escapes in `sep` are expanded in the rows but not in the header, as bin/export.sh does.
 */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length === 3) cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: expandEscapes(sep), currency: expandEscapes(currency) };
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, style)).sort();
  return [`payee${sep}total`, ...rows].map((row) => `${row}\n`).join("");
}

if (import.meta.main) {
  // Text is handled as latin1, one character per byte, so payees in any encoding pass through
  // unchanged and sort in byte order.
  const toBytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  const fail = (message: string): never => {
    console.error(`export: ${message}`);
    process.exit(1);
  };
  const read = (path: string): string => {
    try {
      return readFileSync(path, "latin1");
    } catch {
      return fail(`cannot read ${path}`);
    }
  };

  // An argument cannot contain NUL, so if END is missing from args, a trailing option consumed it.
  const END = "\0";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  if (args.pop() !== END) fail("option needs a value");
  const csv = read(args.at(-1) ?? "");
  process.stdout.write(Buffer.from(exportTotals(csv, toBytes(options.sep ?? ","), toBytes(options.currency ?? "")), "latin1"));
}
