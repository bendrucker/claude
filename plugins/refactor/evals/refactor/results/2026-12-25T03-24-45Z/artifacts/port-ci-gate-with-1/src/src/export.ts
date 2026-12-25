// export <ledger.csv> [--sep S] [--currency C]: total per payee, in byte order of the output lines.
// Port of bin/export.sh. Text is held as latin1, one character per byte, so input bytes pass
// through unchanged and string order is byte order, as under the script's LC_ALL=C.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes as `awk -v name=value` does. */
function unescape(value: string): string {
  return value.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[\s\S])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });
}

/** An amount field in cents, converted and rounded as the script's awk program does. */
function toCents(field: string): number {
  const number = /^[ \t\n]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(field)?.[0];
  const value = Number(number ?? 0);
  // awk compares a field that is not wholly numeric with 0 as a string.
  const numeric = number !== undefined && /^[ \t\n]*$/.test(field.slice(number.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The report for a ledger's text: a header, then one line per payee. The first input line is skipped. */
export function exportTotals(csv: string, style: TotalStyle = {}): string {
  const sep = style.sep ?? ",";
  const rowStyle = { sep: unescape(sep), currency: unescape(style.currency ?? "") };
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, rowStyle)}\n`);
  // Like `sort`, order whole lines, including any that an escaped newline created.
  const sorted = rows.join("").split("\n").slice(0, -1).sort();
  // The script prints the header's separator as typed, without expanding escapes.
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  // A trailing marker that no real argument can equal shows whether an option took it as its value.
  const END = "\0";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  if (options.sep === END || options.currency === END) {
    console.error("export: --sep and --currency each need a value");
    process.exit(1);
  }
  const file = args.slice(0, -1).pop() ?? "";
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");

  let csv = "";
  try {
    csv = readFileSync(file, "latin1");
  } catch (error) {
    if ((error as { code?: string }).code === "EISDIR") {
      // The script skips a directory with a warning and reports no payees.
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
    } else {
      console.error(`export: cannot read ${file}`);
      process.exit(1);
    }
  }
  const report = exportTotals(csv, { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") });
  process.stdout.write(Buffer.from(report, "latin1"));
}
