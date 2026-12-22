// export <ledger.csv> [--sep S] [--currency C]: total per payee, one line each, in byte order.
// The port of bin/export.sh. Text is handled as latin1, one character per byte, so that payees
// in any encoding pass through unchanged and sort as `LC_ALL=C sort` orders them.
import { readFileSync, statSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const toBytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes in an option value, as `awk -v` did: `--sep '\t'` means a tab. */
function unescape(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9A-Fa-f]{1,2})|([\s\S]))/g, (_, octal?: string, hex?: string, char?: string) => {
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char!] ?? char!;
  });
}

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;

/** An amount field in cents, read and rounded the way awk did it. */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0];
  const value = prefix === undefined ? 0 : Number(prefix);
  // awk compares a field as a number only if all of it is one, and as text otherwise.
  const numeric = prefix !== undefined && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The report's lines below the header. The first line of `csv` is its header and is skipped. */
export function totals(csv: string, style: TotalStyle = {}): string[] {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const report = [...cents].map(([payee, total]) => `${formatTotal(payee, total, style)}\n`).join("");
  // Split again before sorting: a separator may itself hold a newline.
  return report.split("\n").slice(0, -1).sort();
}

if (import.meta.main) {
  // No argument can hold a NUL, so an option that consumes this one had no value of its own.
  const END = "\0";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const print = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));
  const fail = (message: string) => {
    console.error(`export: ${message}`);
    process.exitCode = 1;
  };

  const unfinished = (["sep", "currency"] as const).find((name) => options[name] === END);
  if (unfinished) {
    fail(`--${unfinished} needs a value`);
  } else {
    const file = args.filter((arg) => arg !== END).pop() ?? "";
    const sep = toBytes(options.sep ?? ",");
    const currency = toBytes(options.currency ?? "");
    try {
      const isDirectory = statSync(file).isDirectory();
      const csv = isDirectory ? "" : readFileSync(file, "latin1");
      // The header takes the separator as typed; only the rows expand its escapes.
      print(`payee${sep}total`);
      if (isDirectory) console.error(`export: ${file} is a directory: skipped`);
      totals(csv, { sep: unescape(sep), currency: unescape(currency) }).forEach(print);
    } catch {
      fail(`cannot read ${file}`);
    }
  }
}
