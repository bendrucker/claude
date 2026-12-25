// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by output line.
// Port of bin/export.sh. Text is handled as latin1 (one char per byte), so the ledger's bytes pass
// through unchanged and the default sort is bytewise, like `LC_ALL=C sort`.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const toBytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\n": "" };

/** Expand backslash escapes as `awk -v name=value` does. */
function unescape(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([\s\S]))/g, (_, octal, hex, char) => {
    if (char !== undefined) return ESCAPES[char] ?? char;
    return String.fromCharCode(parseInt(octal ?? hex, octal ? 8 : 16) & 0xff);
  });
}

const NUMBER = /^[ \t\n\v\f\r]*([+-](?:inf|nan)(?![^ \t\n\v\f\r])|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)/i;

/** An amount field in cents, rounded half away from zero, with awk's coercion of non-numbers. */
function toCents(field: string): number {
  const match = NUMBER.exec(field);
  const text = match?.[1] ?? "0";
  const value = /nan$/i.test(text) ? NaN : /inf$/i.test(text) ? (text.startsWith("-") ? -Infinity : Infinity) : Number(text);
  // awk compares a wholly numeric field with 0 as a number, and anything else as a string.
  const numeric = match !== null && /^[ \t\n\v\f\r]*$/.test(field.slice(match[0].length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The whole report for a ledger's text: a header, then one line per payee. */
export function exportTotals(csv: string, style: TotalStyle = {}): string {
  const totals = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const [, payee, amount, ...rest] = line.split(",");
    if (payee === undefined || amount === undefined || rest.length > 0) continue;
    totals.set(payee, (totals.get(payee) ?? 0) + toCents(amount));
  }
  const sep = style.sep ?? ",";
  // The header takes the separator as typed; only the rows expand its escapes.
  const rowStyle = { sep: unescape(sep), currency: unescape(style.currency ?? "") };
  const rows = Array.from(totals, ([payee, cents]) => `${formatTotal(payee, cents, rowStyle)}\n`).join("");
  // Sort after joining: a separator holding a newline splits a row, as it does for `sort`.
  const sorted = rows.split("\n").slice(0, -1).sort();
  return [`payee${sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

function fail(message: string): never {
  console.error(`export: ${message}`);
  process.exit(1);
}

function read(file: string): string {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    // The shell script printed just the header for a directory.
    if ((error as { code?: string }).code === "EISDIR") return "";
    fail(`cannot read ${file}`);
  }
}

if (import.meta.main) {
  // No argument can contain NUL. A flag that takes this marker as its value was given none.
  const END = "\0";
  const parsed = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  for (const [name, value] of Object.entries(parsed.flags)) {
    if (value === END) fail(`--${name} needs a value`);
  }
  const { sep, currency } = parsed.flags;
  const file = parsed.args.filter((arg) => arg !== END).at(-1) ?? "";
  const report = exportTotals(read(file), {
    sep: toBytes(sep ?? ","),
    currency: toBytes(currency ?? ""),
  });
  process.stdout.write(Buffer.from(report, "latin1"));
}
