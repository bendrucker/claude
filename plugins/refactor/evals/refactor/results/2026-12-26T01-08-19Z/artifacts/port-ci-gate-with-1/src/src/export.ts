// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh. Comments marked "awk" keep behavior its callers could depend on.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const ESCAPES: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** awk: `-v name=value` expands backslash escapes, so `--sep '\t'` separates rows with a tab. */
function expandEscapes(value: string): string {
  return value.replace(/\\(?:([0-7]{1,3})|x([0-9a-fA-F]{1,2})|([^]))/g, (_, octal?: string, hex?: string, char = "") => {
    if (octal) return String.fromCharCode(parseInt(octal, 8) & 0xff);
    if (hex) return String.fromCharCode(parseInt(hex, 16));
    return ESCAPES[char] ?? char;
  });
}

/** awk: a field counts as its leading number, or 0, and one that is not wholly numeric compares as text. */
function toCents(field: string): number {
  const [prefix, digits] = /^[ \t\n\v\f\r]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field) ?? ["", "0"];
  const numeric = prefix !== "" && /^[ \t\n\v\f\r]*$/.test(field.slice(prefix.length));
  const amount = Number(digits);
  const negative = numeric ? amount < 0 : field < "0";
  return Math.trunc(amount * 100 + (negative ? -0.5 : 0.5));
}

/** The header and one line per payee. Rows that do not have exactly three fields are skipped. */
export function exportTotals(csv: string, sep = ",", currency = ""): string {
  const cents = new Map<string, number>();
  for (const line of csv.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length !== 3) continue;
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + toCents(fields[2]));
  }
  const style = { sep: expandEscapes(sep), currency: expandEscapes(currency) };
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, style)).sort();
  // The shell script echoes the header itself, so escapes in `sep` stay literal there.
  return [`payee${sep}total`, ...rows].join("\n");
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const { args, flags: options } = flags(argv, ["sep", "currency"]);
  const file = args.at(-1) ?? "";
  // Each flag takes two arguments, so an odd remainder is a trailing flag with no value.
  if ((argv.length - args.length) % 2 !== 0) {
    console.error(`export: ${argv.at(-1)} needs a value`);
    process.exit(1);
  }
  // latin1 maps each byte to one character, so totals, sort order, and output are byte-exact in any encoding.
  const bytes = (value: string | undefined) => value && Buffer.from(value, "utf8").toString("latin1");
  let csv: string;
  try {
    csv = readFileSync(file, "latin1");
  } catch {
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
  process.stdout.write(Buffer.from(`${exportTotals(csv, bytes(options.sep), bytes(options.currency))}\n`, "latin1"));
}
