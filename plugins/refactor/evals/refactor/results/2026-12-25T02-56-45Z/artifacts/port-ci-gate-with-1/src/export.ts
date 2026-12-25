// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh. Text is handled as latin1, one character per byte, so that any
// ledger encoding passes through unchanged and string order is byte order (LC_ALL=C).
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** The amount in cents, rounding half away from zero as the awk program did. */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0] ?? "";
  const value = Number(prefix);
  // awk compares a field that is not wholly numeric with 0 as a string.
  const numeric = prefix !== "" && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** Backslash escapes, which `awk -v` expands in the values it is given. */
function unescape(text: string): string {
  return text.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[\s\S])/g, (_, code: string) => {
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    if (code.length > 1) return String.fromCharCode(parseInt(code.slice(1), 16));
    return ESCAPES[code] ?? code;
  });
}

/** The whole report: a header line, then one line per payee. */
export function exportTotals(csv: string, style: Required<TotalStyle>): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length === 3) totals.set(fields[1], (totals.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  // The script expanded escapes in the rows but not in the header.
  const rowStyle = { sep: unescape(style.sep), currency: unescape(style.currency) };
  const rows = Array.from(totals, ([payee, cents]) => `${formatTotal(payee, cents, rowStyle)}\n`).join("");
  // `sort` ordered whole output lines, not payees.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${style.sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  // No argument can contain NUL, so a flag that takes this value had none of its own.
  const END = "\0";
  const parsed = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const { sep = ",", currency = "" } = parsed.flags;
  if (sep === END || currency === END) {
    console.error("export: missing option value");
    process.exit(1);
  }
  const file = parsed.args.at(-2) ?? "";
  let csv = "";
  try {
    csv = readFileSync(file, "latin1");
  } catch (error) {
    // The script skipped a directory with a warning and printed only the header.
    if ((error as { code?: string }).code !== "EISDIR") {
      console.error(`export: cannot read ${file}`);
      process.exit(1);
    }
    console.error(`export: ${file} is a directory: skipped`);
  }
  const report = exportTotals(csv, { sep: bytes(sep), currency: bytes(currency) });
  // Bun ignores an encoding passed to write, so hand it the bytes.
  process.stdout.write(Buffer.from(report, "latin1"));
}
