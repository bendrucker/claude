// export <ledger.csv> [--sep S] [--currency C]: total per payee, rows sorted bytewise.
// Strings here hold one byte per character (latin1), so payees in any encoding pass through
// unchanged and the default string sort is byte order.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes in an option value, so `--sep '\t'` means a tab. */
function unescape(value: string): string {
  return value.replace(/\\(u[0-9a-fA-F]{1,8}|x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[^])/g, (_, code: string) => {
    // Only ASCII survives a \u escape in the C locale.
    if (/^u./.test(code)) return parseInt(code.slice(1), 16) < 0x80 ? String.fromCharCode(parseInt(code.slice(1), 16)) : "?";
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });
}

const NUMBER = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/;

/** An amount field in cents, rounded half away from zero. Text after a leading number is ignored. */
function toCents(field: string): number {
  const prefix = NUMBER.exec(field)?.[0];
  const amount = Number(prefix ?? 0);
  const isNumber = prefix !== undefined && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  // A field that is not wholly a number takes its sign from a text comparison with "0".
  const negative = isNumber ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** The report for a ledger: a header, then one total per payee. Rows without 3 fields are skipped. */
export function exportTotals(csv: string, style: TotalStyle = {}): string {
  const sep = style.sep ?? ",";
  const rowStyle = { sep: unescape(sep), currency: unescape(style.currency ?? "") };
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const [, payee, amount, ...rest] = line.split(",");
    if (payee === undefined || amount === undefined || rest.length > 0) continue;
    totals.set(payee, (totals.get(payee) ?? 0) + toCents(amount));
  }
  const rows = [...totals].map(([payee, cents]) => `${formatTotal(payee, cents, rowStyle)}\n`).join("");
  // The header shows the separator as typed. Sorting is by output line, not by payee.
  return [`payee${sep}total`, ...rows.split("\n").slice(0, -1).sort()].map((line) => `${line}\n`).join("");
}

const toBytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

if (import.meta.main) {
  try {
    const { args, flags: options } = flags(process.argv.slice(2), ["sep", "currency"]);
    const file = args.at(-1) ?? "";
    let csv = "";
    try {
      csv = readFileSync(file, "latin1");
    } catch (error) {
      // A directory gives an empty report and a warning; anything else unreadable is fatal.
      if ((error as { code?: string }).code !== "EISDIR") throw new Error(`cannot read ${file}`);
      console.error(`export: ${file} is a directory: skipped`);
    }
    const style = { sep: toBytes(options.sep ?? ","), currency: toBytes(options.currency ?? "") };
    process.stdout.write(Buffer.from(exportTotals(csv, style), "latin1"));
  } catch (error) {
    console.error(`export: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
