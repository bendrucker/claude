// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh. "As awk" marks behavior the shell version got from awk.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const NUMBER_PREFIX = /^[ \t-\r]*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i;
const BLANK = /^[ \t-\r]*$/;
const ESCAPE = /\\([abfnrtv\\"/]|[0-7]{1,3}|x[\da-fA-F]{1,2})/g;
const ESCAPED: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Amount in cents. As awk, reads the leading number and ignores what follows, so text counts as 0. */
function toCents(amount: string): number {
  const prefix = NUMBER_PREFIX.exec(amount)?.[0] ?? "";
  const value = Number(prefix);
  // As awk, a field that is not wholly numeric compares with 0 as a string, which picks the rounding direction.
  const numeric = prefix !== "" && BLANK.test(amount.slice(prefix.length));
  const negative = numeric ? value < 0 : amount < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** Expand backslash escapes such as `\t`, as awk does for a `-v` value. */
function unescape(text: string): string {
  return text.replace(ESCAPE, (_, code: string) => {
    if (code.startsWith("x")) return String.fromCharCode(Number.parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(Number.parseInt(code, 8) & 0xff);
    return ESCAPED[code] ?? code;
  });
}

/** The report for a `date,payee,amount` CSV: a header, then one total per payee. */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    totals.set(fields[1], (totals.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  // The shell version sorted finished lines, not payees, and left escapes in the header alone.
  const lines = [...totals].flatMap(([payee, cents]) => formatTotal(payee, cents, style).split("\n")).sort();
  return [`payee${sep}total`, ...lines, ""].join("\n");
}

/** The report for a command line, one character per output byte. Throws when an argument is unusable. */
function run(argv: string[]): string {
  // No real argument can contain NUL, so if the sentinel is gone, a trailing flag took it as its value.
  const end = "\0";
  const { args, flags: opts } = flags([...argv, end], ["sep", "currency"]);
  if (args.pop() !== end) throw new Error(`${argv.at(-1)} needs a value`);
  const file = args.at(-1) ?? "";
  // latin1 maps each byte to one character, so any encoding passes through and sorts in byte order.
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  return exportTotals(readLedger(file), bytes(opts.sep ?? ","), bytes(opts.currency ?? ""));
}

function readLedger(file: string): string {
  try {
    return readFileSync(file, "latin1");
  } catch {
    throw new Error(`cannot read ${file}`);
  }
}

if (import.meta.main) {
  try {
    process.stdout.write(Buffer.from(run(process.argv.slice(2)), "latin1"));
  } catch (error) {
    console.error(`export: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}
