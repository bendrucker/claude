// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/**
 * An amount field in cents, rounded half away from zero. As in awk, a malformed amount counts for
 * its leading number, and its rounding direction comes from comparing the text with "0".
 */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0] ?? "";
  const amount = Number(prefix);
  const numeric = prefix !== "" && field.slice(prefix.length).trim() === "";
  const negative = numeric ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** Expand backslash escapes the way `awk -v` does, so `--sep '\t'` separates rows with a tab. */
function unescape(value: string): string {
  return value.replace(/\\(x[\da-fA-F]{1,2}|[0-7]{1,3}|[^])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });
}

/** The header and one total per payee. The header shows `sep` as typed; only rows expand escapes. */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, style));
  // Sort output lines, not payees: the separator takes part in the order.
  const lines = rows.length ? rows.join("\n").split("\n").sort() : [];
  return [`payee${sep}total`, ...lines, ""].join("\n");
}

if (import.meta.main) {
  // argv cannot contain NUL, so a flag holding this marker was given without a value.
  const END = "\0";
  const { args, flags: opts } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const file = args.filter((arg) => arg !== END).at(-1) ?? "";
  const bare = opts.sep === END ? "--sep" : opts.currency === END ? "--currency" : undefined;
  // Latin-1 maps each byte to one character, which keeps any file encoding intact and sorts by byte.
  const bytes = (value: string | undefined) => (value === undefined ? undefined : Buffer.from(value, "utf8").toString("latin1"));
  let csv: string | undefined;
  try {
    if (!bare) csv = readFileSync(file, "latin1");
  } catch {}
  if (csv === undefined) {
    console.error(bare ? `export: ${bare} needs a value` : `export: cannot read ${file}`);
    process.exitCode = 1;
  } else {
    process.stdout.write(Buffer.from(exportTotals(csv, bytes(opts.sep), bytes(opts.currency)), "latin1"));
  }
}
