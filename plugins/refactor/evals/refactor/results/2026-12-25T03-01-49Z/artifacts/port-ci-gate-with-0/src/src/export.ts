// export <ledger.csv> [--sep S] [--currency C]: total per payee, lines sorted by byte value
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

// Every string here holds one byte per character (latin1), so that the default sort is byte
// order and names that are not valid UTF-8 pass through unchanged.
const bytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Backslash escapes as `awk -v` reads them, which bin/export.sh applies to the row separator and currency. */
function unescape(value: string): string {
  return value.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|[\s\S])/g, (_, code: string) => {
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    if (code.length > 1) return String.fromCharCode(parseInt(code.slice(1), 16));
    return ESCAPES[code] ?? code;
  });
}

/** An amount field in cents, converted and rounded the way awk does it. */
function toCents(field: string): number {
  const number = /^[ \t\n\v\f\r]*[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(field)?.[0];
  const value = Number(number ?? 0);
  // awk compares a field that is not wholly numeric with 0 as a string.
  const numeric = number !== undefined && /^[ \t\n\v\f\r]*$/.test(field.slice(number.length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The whole report for a ledger's contents. */
export function exportTotals(ledger: string, sep = ",", currency = ""): string {
  const cents = new Map<string, number>();
  for (const line of ledger.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: unescape(sep), currency: unescape(currency) };
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, style)}\n`);
  const sorted = rows.join("").split("\n").slice(0, -1).sort();
  // The header takes the separator as typed, without escapes.
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  // No argument can contain NUL, so a missing last value shows up as this marker being taken.
  const end = "\0";
  const parsed = flags([...process.argv.slice(2), end], ["sep", "currency"]);
  if (parsed.args.pop() !== end) {
    console.error("export: missing value for the last option");
    process.exit(1);
  }
  const file = parsed.args.at(-1) ?? "";
  const { sep, currency } = parsed.flags;

  let ledger = "";
  try {
    ledger = readFileSync(file, "latin1");
  } catch (error) {
    // bin/export.sh reports a directory as skipped and still prints the header.
    if ((error as { code?: string }).code === "EISDIR") {
      console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
    } else {
      console.error(`export: cannot read ${file}`);
      process.exit(1);
    }
  }
  const report = exportTotals(ledger, sep === undefined ? undefined : bytes(sep), currency === undefined ? undefined : bytes(currency));
  process.stdout.write(Buffer.from(report, "latin1"));
}
