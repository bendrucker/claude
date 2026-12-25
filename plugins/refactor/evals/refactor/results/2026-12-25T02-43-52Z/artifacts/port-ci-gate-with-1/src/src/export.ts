// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by line.
// Port of bin/export.sh. Text is handled as latin1, one character per byte, so that any
// input encoding passes through unchanged and the default sort is bytewise (LC_ALL=C).
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;
const BLANK = /^[ \t\n\v\f\r]*$/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** The backslash escapes `awk -v` expands in an assigned value. */
function unescape(value: string): string {
  return value.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|[\s\S])/g, (_, code: string) => {
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    if (code.length > 1) return String.fromCharCode(parseInt(code.slice(1), 16));
    return ESCAPES[code] ?? code;
  });
}

/** An amount field in cents, read as awk reads it: leading number or zero, halves away from zero. */
function toCents(field: string): number {
  const match = NUMBER.exec(field);
  const value = match ? Number(match[0]) : 0;
  // awk compares a field that is not wholly numeric with 0 as a string.
  const negative = match && BLANK.test(field.slice(match[0].length)) ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The whole report for a ledger's text. The header keeps `sep` as typed; rows expand its escapes. */
export function exportTotals(ledger: string, { sep = ",", currency = "" }: TotalStyle = {}): string {
  const cents = new Map<string, number>();
  for (const line of ledger.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, style)}\n`).join("");
  // Sorted as `sort` saw them: by output line, which an escaped newline can split.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  // The appended marker is left over unless a trailing --sep or --currency took it as its value.
  const END = "\0";
  const parsed = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  if (parsed.args.pop() !== END) {
    console.error("export: missing value for the last option");
    process.exit(1);
  }
  const file = parsed.args.at(-1) ?? "";
  let ledger: string;
  try {
    ledger = readFileSync(file, "latin1");
  } catch {
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
  const { sep, currency } = parsed.flags;
  const report = exportTotals(ledger, {
    ...(sep !== undefined && { sep: bytes(sep) }),
    ...(currency !== undefined && { currency: bytes(currency) }),
  });
  process.stdout.write(Buffer.from(report, "latin1"));
}
