// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh, which runs gawk under LC_ALL=C; the comments note where gawk semantics
// are reproduced on purpose.
import { readFileSync } from "node:fs";
import { formatTotal, type TotalStyle } from "./format";

// gawk treats a field as a number for comparisons only when the whole field, apart from
// surrounding blanks, looks like one. Otherwise `$3 < 0` is a string comparison against "0".
const BLANK = "[ \\t\\n\\r\\f\\v]*";
const NUMBER = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?";
const STRNUM = new RegExp(`^${BLANK}${NUMBER}${BLANK}$`);
const PREFIX = new RegExp(`^${BLANK}(${NUMBER})`);

/** The value gawk gives a field in arithmetic: its longest numeric prefix, or 0. */
function numeric(field: string): number {
  const match = PREFIX.exec(field);
  return match ? Number(match[1]) : 0;
}

/** Amount in whole cents, rounded half away from zero as `int($3 * 100 ± 0.5)` does. */
function cents(field: string): number {
  const value = numeric(field);
  const negative = STRNUM.test(field) ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** Byte order, as `sort` uses under LC_ALL=C. Strings here hold one byte per character. */
const byteOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** A string as one character per UTF-8 byte, the form `exportTotals` works in. */
export const toBytes = (text: string): string => String.fromCharCode(...new TextEncoder().encode(text));

const ESCAPES: Record<string, string> = { "\\": "\\", '"': '"', a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/**
 * Decode backslash escapes the way gawk does for `-v name=value`, which is how the shell script
 * passed --sep and --currency to the rows (the header line got the raw value). Unknown escapes
 * keep the character and report a warning through `warn`.
 */
export function awkEscapes(value: string, warn: (message: string) => void = () => {}): string {
  return value.replace(/\\(x[0-9a-fA-F]{0,2}|[0-7]{1,3}|[^]?)/g, (whole, esc: string) => {
    if (esc === "") return "\\";
    if (esc[0] === "x") {
      if (esc.length > 1) return String.fromCharCode(parseInt(esc.slice(1), 16));
      warn("no hex digits in `\\x' escape sequence");
      return "x";
    }
    if (/^[0-7]/.test(esc)) return String.fromCharCode(parseInt(esc, 8));
    if (esc in ESCAPES) return ESCAPES[esc];
    warn(`escape sequence \`${whole}' treated as plain \`${esc}'`);
    return esc;
  });
}

/**
 * The export lines for a ledger CSV: a header, then one total per payee, all in byte order.
 * Like the awk it replaces, it works on bytes: `csv` and `style` hold one byte per character
 * (read the file as latin1, pass arguments through `toBytes`), and so do the lines returned.
 * `style` holds the values as given; escapes in them are decoded for the rows only.
 */
export function exportTotals(csv: string, style: TotalStyle = {}, warn?: (message: string) => void): string[] {
  const totals = new Map<string, number>();
  csv.split("\n").forEach((line, i) => {
    const fields = line === "" ? [] : line.split(",");
    if (i === 0 || fields.length !== 3) return;
    totals.set(fields[1], (totals.get(fields[1]) ?? 0) + cents(fields[2]));
  });
  const rowStyle = { sep: awkEscapes(style.sep ?? ",", warn), currency: awkEscapes(style.currency ?? "", warn) };
  // A decoded newline splits a row in two, and the script's `sort` then ordered the pieces.
  const rows = [...totals].flatMap(([payee, total]) => formatTotal(payee, total, rowStyle).split("\n"));
  return [`payee${style.sep ?? ","}total`, ...rows.sort(byteOrder)];
}

if (import.meta.main) {
  let file = "";
  const style: TotalStyle = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--sep" || arg === "--currency") {
      const value = argv[++i];
      if (value === undefined) {
        console.error(`export: ${arg} needs a value`);
        process.exit(1);
      }
      if (arg === "--sep") style.sep = toBytes(value);
      else style.currency = toBytes(value);
    } else file = arg;
  }
  let csv: string;
  try {
    csv = readFileSync(file, "latin1");
  } catch (error) {
    // awk skipped a directory with a warning, so the script printed the header alone.
    if ((error as { code?: string }).code !== "EISDIR") {
      console.error(`export: cannot read ${file}`);
      process.exit(1);
    }
    console.error(`export: warning: ${file} is a directory: skipped`);
    csv = "";
  }
  const lines = exportTotals(csv, style, (message) => console.error(`export: warning: ${message}`));
  process.stdout.write(Uint8Array.from(lines.join("\n") + "\n", (c) => c.charCodeAt(0)));
}
