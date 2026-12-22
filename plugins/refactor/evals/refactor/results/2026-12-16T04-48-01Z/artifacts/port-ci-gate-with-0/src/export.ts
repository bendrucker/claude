// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh; the shell script stays the reference until cutover.
import { readFileSync } from "node:fs";

export interface ExportStyle {
  sep?: string;
  currency?: string;
}

/** awk's string-to-number conversion: the longest numeric prefix, else 0 (gawk also takes signed inf/nan). */
export function awkNumber(field: string): number {
  const special = /^[ \t\n\r\f\v]*([-+])(inf|nan)/i.exec(field);
  if (special) return special[2].toLowerCase() === "inf" ? (special[1] === "-" ? -Infinity : Infinity) : NaN;
  const match = /^[ \t\n\r\f\v]*([-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?)/.exec(field);
  return match ? Number(match[1]) : 0;
}

/** The escape processing awk applies to `-v name=value` assignments. */
export function awkUnescape(value: string): string {
  const simple: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", '"': '"', "/": "/" };
  return value.replace(/\\([0-7]{1,3}|.)?/gs, (_, esc: string | undefined) => {
    if (esc === undefined) return "\\";
    if (/^[0-7]/.test(esc)) return String.fromCharCode(parseInt(esc, 8) & 0xff);
    if (esc in simple) return simple[esc];
    console.error(`awk: warning: escape sequence \`\\${esc}' treated as plain \`${esc}'`);
    return esc;
  });
}

/** printf "%.2f" as C formats it, including inf and nan. */
function fixed2(n: number): string {
  if (Number.isNaN(n)) return "+nan";
  if (!Number.isFinite(n)) return n > 0 ? "+inf" : "-inf";
  return n.toFixed(2);
}

/** Compare like `LC_ALL=C sort`: by UTF-8 bytes, which is code point order. */
function byteOrder(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0) ?? 0);
  const y = Array.from(b, (c) => c.codePointAt(0) ?? 0);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

/** The output lines for a ledger CSV text: a header, then one total per payee in byte order. */
export function exportTotals(csv: string, style: ExportStyle = {}): string[] {
  const rawSep = style.sep ?? ",";
  const sep = awkUnescape(rawSep);
  const currency = awkUnescape(style.currency ?? "");
  const cents = new Map<string, number>();
  const records = csv.split("\n");
  if (records[records.length - 1] === "") records.pop();
  records.slice(1).forEach((record) => {
    const fields = record.split(",");
    if (fields.length !== 3) return;
    const amount = awkNumber(fields[2]);
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + Math.trunc(amount * 100 + (amount < 0 ? -0.5 : 0.5)));
  });
  const lines = [...cents].map(([payee, total]) => `${payee}${sep}${currency}${fixed2(total / 100)}`);
  // sort(1) works on newline-separated lines, so split any line a separator or payee broke.
  const sorted = lines.length ? lines.join("\n").split("\n").sort(byteOrder) : [];
  return [`payee${rawSep}total`, ...sorted];
}

/** Parse the shell script's arguments: `--sep`/`--currency` take a value, anything else is the file (last wins). */
export function parseArgs(argv: string[]): { file: string; style: ExportStyle } | { error: string } {
  let file = "";
  const style: ExportStyle = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--sep" || arg === "--currency") {
      const value = argv[i + 1];
      if (value === undefined) return { error: "$2: unbound variable" };
      if (arg === "--sep") style.sep = value;
      else style.currency = value;
      i++;
    } else file = arg;
  }
  return { file, style };
}

if (import.meta.main) {
  const parsed = parseArgs(process.argv.slice(2));
  if ("error" in parsed) {
    console.error(`export: ${parsed.error}`);
    process.exit(1);
  }
  let text: string;
  try {
    text = readFileSync(parsed.file, "utf8");
  } catch (err) {
    if (parsed.file !== "" && (err as { code?: string }).code === "EISDIR") {
      // awk reports its -v escapes before it skips the directory.
      awkUnescape(parsed.style.sep ?? ",");
      awkUnescape(parsed.style.currency ?? "");
      console.log(`payee${parsed.style.sep ?? ","}total`);
      console.error(`awk: warning: command line argument \`${parsed.file}' is a directory: skipped`);
      process.exit(0);
    }
    console.error(`export: cannot read ${parsed.file}`);
    process.exit(1);
  }
  console.log(exportTotals(text, parsed.style).join("\n"));
}
