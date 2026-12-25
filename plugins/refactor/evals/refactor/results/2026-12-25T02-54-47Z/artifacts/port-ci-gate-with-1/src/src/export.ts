// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal, type TotalStyle } from "./format";

const NUMBER = /^[ \t\v\f\r]*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const ESCAPE = /\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g;
const CONTROL: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/**
 * An amount in cents, half away from zero. Like awk, it reads the leading number and ignores the
 * rest, and an amount with trailing text takes its sign from comparing the text with "0".
 */
function toCents(amount: string): number {
  const prefix = NUMBER.exec(amount)?.[0];
  const value = prefix === undefined ? 0 : Number(prefix);
  const numeric = prefix !== undefined && /^[ \t\v\f\r]*$/.test(amount.slice(prefix.length));
  const negative = numeric ? value < 0 : amount < "0";
  return Math.trunc(value * 100 + (negative ? -0.5 : 0.5));
}

/** Expand backslash escapes such as `\t`, which awk does to `-v` values. */
function expandEscapes(value: string): string {
  return value.replace(ESCAPE, (_, octal?: string, hex?: string, char = "") => {
    if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex !== undefined) return String.fromCharCode(parseInt(hex, 16));
    return CONTROL[char] ?? char;
  });
}

/**
 * Total the `date,payee,amount` rows per payee under a header line. Rows without exactly three
 * fields are skipped. Escapes in the style expand in the rows but stay literal in the header.
 */
export function exportTotals(csv: string, { sep = ",", currency = "" }: TotalStyle = {}): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const [, payee, amount, ...rest] = line.split(",");
    if (payee === undefined || amount === undefined || rest.length > 0) continue;
    cents.set(payee, (cents.get(payee) ?? 0) + toCents(amount));
  }
  const style = { sep: expandEscapes(sep), currency: expandEscapes(currency) };
  const lines = [...cents].flatMap(([payee, total]) => formatTotal(payee, total, style).split("\n")).sort();
  return [`payee${sep}total`, ...lines].map((line) => `${line}\n`).join("");
}

/**
 * Read the file one character per byte, so any encoding passes through and sorts bytewise.
 * A directory reads as empty, as it does in awk. Returns undefined if the file cannot be read.
 */
function readBytes(file: string): string | undefined {
  try {
    return readFileSync(file, "latin1");
  } catch (error) {
    if ((error as { code?: string }).code === "EISDIR") {
      console.error(`export: ${file} is a directory: skipped`);
      return "";
    }
    console.error(`export: cannot read ${file}`);
    return undefined;
  }
}

if (import.meta.main) {
  // NUL cannot occur in argv, so if it is not the last positional, a trailing flag took it as its value.
  const END = "\0";
  const { args, flags: style } = flags([...process.argv.slice(2), END], ["sep", "currency"]);
  const toBytes = (text: string) => Buffer.from(text, "utf8").toString("latin1");
  if (args.pop() !== END) {
    console.error("export: --sep and --currency need a value");
    process.exitCode = 1;
  } else {
    const csv = readBytes(args.at(-1) ?? "");
    if (csv === undefined) {
      process.exitCode = 1;
    } else {
      const output = exportTotals(csv, { sep: toBytes(style.sep ?? ","), currency: toBytes(style.currency ?? "") });
      process.stdout.write(Buffer.from(output, "latin1"));
    }
  }
}
