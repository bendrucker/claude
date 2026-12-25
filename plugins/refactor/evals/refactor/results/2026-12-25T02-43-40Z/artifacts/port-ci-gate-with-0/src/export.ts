// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
// Text is handled as latin1, one character per byte, so that any input encoding passes through
// unchanged and the default sort is byte order.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const bytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Backslash escapes as `awk -v` reads them, so `--sep '\t'` means a tab. */
function unescape(text: string): string {
  return text.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[\s\S])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });
}

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;

/** An amount in cents: the leading number of the field (else 0), rounded half away from zero. */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0];
  const value = Number(prefix ?? 0);
  // awk compares a field that is not wholly numeric with 0 as a string.
  const numeric = prefix !== undefined && /^[ \t\n]*$/.test(field.slice(prefix.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The whole report for a ledger's contents. `csv`, `sep` and `currency` are latin1 byte strings. */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    totals.set(fields[1], (totals.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...totals].map(([payee, cents]) => `${formatTotal(payee, cents, style)}\n`).join("");
  // Whole lines are sorted, not payees. The header keeps `sep` as typed, escapes and all.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  // A marker after the last argument shows whether a flag was left without its value.
  const end = "\0";
  const parsed = flags([...argv, end], ["sep", "currency"]);
  const { sep, currency } = parsed.flags;
  const file = parsed.args.filter((arg) => arg !== end).pop() ?? "";

  if (sep === end || currency === end) {
    console.error("export: missing value for the last option");
    process.exitCode = 1;
  } else {
    let csv: string | undefined;
    try {
      csv = readFileSync(file, "latin1");
    } catch {
      console.error(`export: cannot read ${file}`);
      process.exitCode = 1;
    }
    if (csv !== undefined) {
      const report = exportTotals(csv, bytes(sep ?? ","), bytes(currency ?? ""));
      process.stdout.write(Buffer.from(report, "latin1"));
    }
  }
}
