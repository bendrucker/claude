// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by output line.
// Strings here hold one byte per character (latin1), so comparing them compares bytes.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";
import type { TotalStyle } from "./format";

const NUMBER = /^[ \t\n\v\f\r]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/;
const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Expand backslash escapes as `awk -v` does. The shell script applied this to rows, not the header. */
function unescape(value: string): string {
  return value.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|[\s\S])/g, (_, code: string) => {
    if (/^x./.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16));
    if (/^[0-7]/.test(code)) return String.fromCharCode(parseInt(code, 8) & 0xff);
    return ESCAPES[code] ?? code;
  });
}

/** An amount field in cents, rounded half away from zero. */
function toCents(field: string): number {
  const match = NUMBER.exec(field);
  const value = match ? Number(match[1]) : 0;
  // As in awk, a field that is not wholly a number takes its sign from a text comparison with "0".
  const numeric = match !== null && /^[ \t\n\v\f\r]*$/.test(field.slice(match[0].length));
  const negative = numeric ? value < 0 : field < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** The export of a ledger CSV. Rows without exactly three fields are skipped. */
export function exportTotals(csv: string, style: Required<TotalStyle>): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    const [, payee, amount] = fields;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  const rowStyle = { sep: unescape(style.sep), currency: unescape(style.currency) };
  const rows = [...cents].map(([payee, total]) => `${formatTotal(payee, total, rowStyle)}\n`);
  // Sort physical lines, as `sort` did, even if a separator contains a newline.
  const sorted = rows.join("").split("\n").slice(0, -1).sort();
  return [`payee${style.sep}total`, ...sorted].map((line) => `${line}\n`).join("");
}

const bytes = (text: string): string => Buffer.from(text, "utf8").toString("latin1");

/** The exit code, and the export to print when there is one. */
function run(argv: string[]): { code: number; output?: string } {
  // A marker after the last argument shows which option, if any, ran out of arguments.
  const end = "\0";
  const { args, flags: options } = flags([...argv, end], ["sep", "currency"]);
  const missing = (["sep", "currency"] as const).find((name) => options[name] === end);
  if (missing) {
    console.error(`export: --${missing} needs a value`);
    return { code: 1 };
  }
  args.pop();
  const file = args[args.length - 1] ?? "";
  let csv = "";
  try {
    csv = readFileSync(file, "latin1");
  } catch (error) {
    // The shell script warned about a directory and exported no rows.
    if ((error as { code?: string }).code !== "EISDIR") {
      console.error(`export: cannot read ${file}`);
      return { code: 1 };
    }
    console.error(`export: ${file} is a directory: skipped`);
  }
  const style = { sep: bytes(options.sep ?? ","), currency: bytes(options.currency ?? "") };
  return { code: 0, output: exportTotals(csv, style) };
}

if (import.meta.main) {
  const { code, output } = run(process.argv.slice(2));
  if (output !== undefined) process.stdout.write(Buffer.from(output, "latin1"));
  process.exitCode = code;
}
