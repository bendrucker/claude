// export <ledger.csv> [--sep S] [--currency C]: total per payee, one line each, in byte order.
// Port of bin/export.sh. Text is held one character per byte, so the ledger's bytes pass through
// unchanged whatever its encoding, and the default string order is byte order.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const toBytes = (text: string): string => Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("");

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Backslash escapes as `awk -v` reads them, so `--sep '\t'` separates the rows with a tab. */
const unescape = (text: string): string =>
  text.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[\s\S])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });

/** An amount field in cents, rounded half away from zero, read the way awk reads it. */
function toCents(field: string): number {
  const number = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(field)?.[0] ?? "";
  const value = Number(number.trim());
  // awk compares a field that is not wholly a number with "0" as text, which decides the rounding.
  const numeric = number !== "" && /^[ \t\n\v\f\r]*$/.test(field.slice(number.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The export of a ledger's bytes (one character each): a header, then `payee,total` lines. */
export function exportTotals(ledger: string, style: { sep?: string | undefined; currency?: string | undefined } = {}): string {
  const sep = toBytes(style.sep ?? ",");
  const rowStyle = { sep: unescape(sep), currency: unescape(toBytes(style.currency ?? "")) };
  const totals = new Map<string, number>();
  for (const line of ledger.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    totals.set(payee, (totals.get(payee) ?? 0) + toCents(amount));
  }
  // Sorted as `sort` did: whole output lines, including any that an escaped newline splits.
  const rows = Array.from(totals, ([payee, cents]) => `${formatTotal(payee, cents, rowStyle)}\n`).join("");
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

/** The file's bytes. A directory reads as an empty ledger, as it did under awk. */
function readLedger(file: string): string {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    if ((error as { code?: string }).code === "EISDIR") return "";
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
}

if (import.meta.main) {
  const { args, flags: style, missing } = flags(process.argv.slice(2), ["sep", "currency"]);
  if (missing) {
    console.error(`export: --${missing} needs a value`);
    process.exit(1);
  }
  const output = exportTotals(readLedger(args.at(-1) ?? ""), style);
  process.stdout.write(Uint8Array.from(output, (c) => c.charCodeAt(0)));
}
