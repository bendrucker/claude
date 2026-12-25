// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER_PREFIX = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([^]*)/;

/** An amount field in cents, rounded half away from zero, read the way awk reads a number. */
function toCents(field: string): number {
  const match = NUMBER_PREFIX.exec(field);
  const value = match ? Number(match[1]) : 0;
  // awk compares a field that is not entirely a number with 0 as text, so "+5x" rounds down.
  const numeric = match !== null && !/[^ \t\n\v\f\r]/.test(match[2]);
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/**
 * One line per payee, in code unit order. Rows without exactly three fields are skipped, as is
 * the header. Pass byte (latin1) strings to get the byte order of `LC_ALL=C sort`.
 */
export function exportTotals(csv: string, style: TotalStyle = {}): string[] {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const [, payee, amount, ...rest] = line.split(",");
    if (payee === undefined || amount === undefined || rest.length > 0) continue;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  // A style containing a newline makes several lines of one total, and each is sorted by itself.
  return [...cents].flatMap(([payee, total]) => formatTotal(payee, total, style).split("\n")).sort();
}

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\n": "" };

/** Expand backslash escapes in a byte string, as `awk -v` does. */
function unescapeBytes(text: string): string {
  return text.replace(/\\(?:x([\da-fA-F]{1,2})|([0-7]{1,3})|([^]))/g, (_, hex?: string, octal?: string, char = "") => {
    if (hex !== undefined) return String.fromCharCode(parseInt(hex, 16));
    if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    return ESCAPES[char] ?? char;
  });
}

/** The file as a byte string, so that a ledger in any encoding passes through unchanged. */
function readLedger(file: string): string | undefined {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    if ((error as { code?: string }).code !== "EISDIR") return undefined;
    console.error(`export: ${file} is a directory: skipped`);
    return "";
  }
}

function main(argv: string[]): { output: string; exitCode: number } {
  const names = ["sep", "currency"] as const;
  const { args, flags: options } = flags(argv, names);
  // An extra argument stays positional unless a trailing flag was still waiting for its value.
  if (flags([...argv, ""], names).args.length === args.length) {
    console.error(`export: ${argv.at(-1)} needs a value`);
    return { output: "", exitCode: 1 };
  }
  const file = args.at(-1) ?? "";
  const csv = readLedger(file);
  if (csv === undefined) {
    console.error(`export: cannot read ${file}`);
    return { output: "", exitCode: 1 };
  }
  const sep = Buffer.from(options.sep ?? ",", "utf8").toString("latin1");
  const currency = Buffer.from(options.currency ?? "", "utf8").toString("latin1");
  // Only the rows expand escapes: the header has always printed --sep as given.
  const rows = exportTotals(csv, { sep: unescapeBytes(sep), currency: unescapeBytes(currency) });
  return { output: [`payee${sep}total`, ...rows].map((line) => `${line}\n`).join(""), exitCode: 0 };
}

if (import.meta.main) {
  const { output, exitCode } = main(process.argv.slice(2));
  process.stdout.write(Buffer.from(output, "latin1"));
  process.exitCode = exitCode;
}
