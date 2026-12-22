// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([^]*)$/;
const BLANK = /^[ \t\n\v\f\r]*$/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** An amount field in whole cents, read as awk reads it: a leading number counts, other text is 0. */
function toCents(field: string): number {
  const match = NUMBER.exec(field);
  const amount = match ? Number(match[1]) : 0;
  // awk compares a field that is not entirely a number with "0" as text, which decides the rounding.
  const negative = match && BLANK.test(match[2]) ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** Expand backslash escapes as `awk -v` does, so `--sep '\t'` separates with a tab. */
function unescape(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g, (_match, octal?: string, hex?: string, char = "") => {
    if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex !== undefined) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char] ?? char;
  });
}

/** The header and one total line per payee. Only rows with exactly three fields count. */
export function exportTotals(csv: string, { sep = ",", currency = "" }: TotalStyle = {}): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, style)}\n`);
  // Sort whole output lines, not payees: "A B,1" sorts before "A,1". The header keeps `sep` unexpanded.
  const lines = rows.join("").split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...lines].map((line) => `${line}\n`).join("");
}

function fail(message: string): never {
  console.error(`export: ${message}`);
  process.exit(1);
}

function parse(argv: string[]) {
  try {
    return flags(argv, ["sep", "currency"]);
  } catch (error) {
    return fail((error as Error).message);
  }
}

function read(file: string): string {
  try {
    return readFileSync(file, "latin1");
  } catch {
    return fail(`cannot read ${file}`);
  }
}

if (import.meta.main) {
  const { args, flags: style } = parse(process.argv.slice(2));
  // One character per byte (latin1) throughout, so any file encoding passes through and sorts by byte.
  const bytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  const csv = read(args.at(-1) ?? "");
  const out = exportTotals(csv, { sep: bytes(style.sep ?? ","), currency: bytes(style.currency ?? "") });
  process.stdout.write(Buffer.from(out, "latin1"));
}
