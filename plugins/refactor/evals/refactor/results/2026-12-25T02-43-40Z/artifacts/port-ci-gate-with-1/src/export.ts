// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by output line.
// Port of bin/export.sh. Text is held as one character per byte (latin1), so ledger bytes pass
// through unchanged and the default sort is byte order, as `LC_ALL=C sort` was.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/;

/** An amount field in whole cents, read as awk read it: leading number, else zero. */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0];
  const value = Number(prefix ?? 0);
  // awk compared a field that is not wholly a number with "0" as a string.
  const numeric = prefix !== undefined && /^[ \t\r]*$/.test(field.slice(prefix.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

const ESCAPES: Record<string, string> = { "\\": "\\", a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes as `awk -v` did. */
function unescape(value: string): string {
  return value.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|[\\abfnrtv])/g, (_, code: string) =>
    ESCAPES[code] ?? String.fromCharCode(parseInt(code.replace("x", ""), code.startsWith("x") ? 16 : 8)),
  );
}

/** The whole report for a ledger: a header, then one line per payee. */
export function exportTotals(csv: string, style: Required<TotalStyle>): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const rowStyle = { sep: unescape(style.sep), currency: unescape(style.currency) };
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, rowStyle)}\n`);
  // The header takes the separator as typed. Rows are sorted line by line.
  const sorted = rows.join("").split("\n").slice(0, -1).sort();
  return [`payee${style.sep}total`, ...sorted, ""].join("\n");
}

if (import.meta.main) {
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  try {
    const { args, flags: options } = flags(process.argv.slice(2), ["sep", "currency"]);
    const file = args.at(-1) ?? "";
    let csv: string;
    try {
      csv = readFileSync(file, "latin1");
    } catch {
      throw new Error(`cannot read ${file}`);
    }
    const style = { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") };
    process.stdout.write(Buffer.from(exportTotals(csv, style), "latin1"));
  } catch (error) {
    console.error(`export: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
