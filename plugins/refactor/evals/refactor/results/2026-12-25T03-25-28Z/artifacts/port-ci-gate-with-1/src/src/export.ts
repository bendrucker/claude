// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t-\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
const BLANK = /^[ \t-\r]*$/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` separates with a tab. */
function unescape(text: string): string {
  return text.replace(/\\(?:x([\da-fA-F]{1,2})|([0-7]{1,3})|([^]))/g, (_, hex?: string, octal?: string, char = "") => {
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    return ESCAPES[char] ?? char;
  });
}

/** Round an amount to cents, half away from zero. Reads a leading number as awk does, or 0 without one. */
function toCents(amount: string): number {
  const match = NUMBER.exec(amount);
  const value = Number(match?.[1] ?? 0);
  // awk compares a field that is not entirely a number with "0" as a string.
  const numeric = match !== null && BLANK.test(amount.slice(match[0].length));
  const negative = numeric ? value < 0 : amount < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** Total a `date,payee,amount` ledger per payee. Rows without exactly three fields are skipped. */
export function exportTotals(csv: string, { sep = ",", currency = "" }: TotalStyle = {}): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    totals.set(payee, (totals.get(payee) ?? 0) + toCents(amount));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  // Sort the printed lines, not the payees: the separator takes part in the order.
  const lines = [...totals].flatMap(([payee, cents]) => formatTotal(payee, cents, style).split("\n")).sort();
  // The header shows the separator as given, escapes included.
  return [`payee${sep}total`, ...lines].map((line) => `${line}\n`).join("");
}

/** Read a ledger as one character per byte, or undefined after reporting that it cannot be read. */
function readLedger(file: string): string | undefined {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    if ((error as { code?: string }).code === "EISDIR") {
      console.error(`export: warning: ${file} is a directory: skipped`);
      return "";
    }
    console.error(`export: cannot read ${file}`);
    return undefined;
  }
}

/** The bytes to print for these arguments, or undefined after reporting an error. */
function run(argv: string[]): Uint8Array | undefined {
  // argv cannot contain NUL, so the marker goes missing only when a trailing flag took it as its value.
  const { args, flags: options } = flags([...argv, "\0"], ["sep", "currency"]);
  if (args.pop() !== "\0") {
    console.error(`export: ${argv.at(-1)} needs a value`);
    return undefined;
  }
  const csv = readLedger(args.at(-1) ?? "");
  if (csv === undefined) return undefined;
  // One character per byte throughout, so text in every encoding passes unchanged and sorts by byte.
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  const style = { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") };
  return Buffer.from(exportTotals(csv, style), "latin1");
}

if (import.meta.main) {
  const output = run(process.argv.slice(2));
  if (output) process.stdout.write(output);
  else process.exitCode = 1;
}
