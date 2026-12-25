// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

export interface ExportOptions {
  sep: string;
  currency: string;
}

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` puts a tab in the rows. */
function unescapeAwk(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g, (_match, octal?: string, hex?: string, char?: string) => {
    if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex !== undefined) return String.fromCharCode(parseInt(hex, 16));
    const c = char ?? "";
    return ESCAPES[c] ?? c;
  });
}

const NUMBER_PREFIX = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/;
const BLANK = /^[ \t\n\v\f\r]*$/;

/** Round an amount field to cents, reading it as awk does: a numeric prefix counts, and a field without one is 0. */
function toCents(field: string): number {
  const match = NUMBER_PREFIX.exec(field);
  const amount = match ? Number(match[1]) : 0;
  // awk compares a field that is not entirely a number as a string.
  const numeric = match !== null && BLANK.test(field.slice(match[0].length));
  const negative = numeric ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/**
 * The header line, then one total per payee. Strings hold one byte per character (latin1), which
 * keeps payees in any encoding intact and makes the default sort the byte order of `LC_ALL=C sort`.
 */
export function exportTotals(csv: string, { sep, currency }: ExportOptions): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const [, payee, amount, ...extra] = line.split(",");
    if (payee === undefined || amount === undefined || extra.length > 0) continue;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  const style = { sep: unescapeAwk(sep), currency: unescapeAwk(currency) };
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, style));
  // Sort output lines rather than payees, as `sort` did: an escaped newline in the style splits a row.
  const lines = rows.length > 0 ? rows.join("\n").split("\n").sort() : [];
  // The header takes the separator as typed: the shell script never expanded escapes there.
  return [`payee${sep}total`, ...lines].map((line) => `${line}\n`).join("");
}

function readLedger(path: string): string | undefined {
  try {
    return readFileSync(path, "latin1");
  } catch {
    return undefined;
  }
}

if (import.meta.main) {
  // No real argument can contain NUL, so the marker goes missing only when a trailing flag took it as its value.
  const END = "\0";
  const { args, flags: options } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const complete = args.pop() === END;
  const file = args.at(-1) ?? "";
  const csv = complete ? readLedger(file) : undefined;
  if (csv === undefined) {
    console.error(complete ? `export: cannot read ${file}` : "export: --sep and --currency need a value");
    process.exitCode = 1;
  } else {
    const bytes = (value: string) => Buffer.from(value, "utf8").toString("latin1");
    const output = exportTotals(csv, { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") });
    // Bun ignores the encoding argument of stdout.write, so hand it bytes.
    process.stdout.write(Buffer.from(output, "latin1"));
  }
}
