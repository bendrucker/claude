// export <ledger.csv> [--sep S] [--currency C]: total per payee, one line each, in byte order.
// Port of bin/export.sh. Text is handled as one character per byte ("latin1"), so sorting matches
// `LC_ALL=C sort` and a file that isn't valid UTF-8 comes out with its bytes unchanged.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

/** The amount in cents, read and rounded the way the awk script did. */
function toCents(field: string): number {
  const prefix = /^[ \t\n\v\f\r]*([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?)/.exec(field);
  const amount = prefix ? Number(prefix[1]) : 0;
  // awk compares a field as a number only if all of it is one, and otherwise as a string.
  const isNumber = prefix !== null && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix[0].length));
  const negative = isNumber ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** The whole report for a ledger. The header uses `headerSep`, the rows use `style`. */
export function exportTotals(csv: string, headerSep: string, style: TotalStyle): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, style)}\n`).join("");
  // Sort physical lines, as `| sort` did, even when a separator contains a newline.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${headerSep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

/** Expand backslash escapes as `awk -v` does, so `--sep '\t'` separates rows with a tab. */
function unescapeAwk(value: string): string {
  const named: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
  return value.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[^])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return named[code] ?? code;
  });
}

const toBytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

if (import.meta.main) {
  // A flag given last consumes this marker, which is how a missing value is detected.
  const END = "\0end";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  if (args.pop() !== END) {
    console.error("export: missing value for --sep or --currency");
    process.exit(1);
  }
  const file = args.at(-1) ?? "";
  let csv: string;
  try {
    csv = readFileSync(file, "latin1");
  } catch {
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
  const sep = toBytes(options.sep ?? ",");
  const currency = toBytes(options.currency ?? "");
  const report = exportTotals(csv, sep, { sep: unescapeAwk(sep), currency: unescapeAwk(currency) });
  // Bun ignores an encoding passed to stdout.write, so convert to bytes first.
  process.stdout.write(Buffer.from(report, "latin1"));
}
