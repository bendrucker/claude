// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh; the quirks below are kept on purpose so existing callers see the same output.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

const NUMERIC_PREFIX = /^[ \t\n]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/;
const WHOLE_NUMBER = /^[ \t\n]*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[ \t\n]*$/;

/** awk's string-to-number: the leading numeric prefix, or 0. */
function awkNumber(field: string): number {
  const m = NUMERIC_PREFIX.exec(field);
  return m ? Number(m[0].trim()) : 0;
}

/** awk's `field < 0`: numeric when the field looks like a number, otherwise a string comparison with "0". */
function awkNegative(field: string, value: number): boolean {
  return WHOLE_NUMBER.test(field) ? value < 0 : field < "0";
}

/** awk -v processes backslash escapes in the value; the header line does not go through awk. */
function awkUnescape(s: string): string {
  const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "/": "/", a: "\x07", b: "\b", f: "\f", v: "\v" };
  return s.replace(/\\([0-7]{1,3}|.)/gs, (all, c: string) => (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8) & 255) : (map[c] ?? all)));
}

/** LC_ALL=C sort order: by UTF-8 bytes, which is code point order. */
function byteOrder(a: string, b: string): number {
  const x = Array.from(a, (c) => c.codePointAt(0) ?? 0);
  const y = Array.from(b, (c) => c.codePointAt(0) ?? 0);
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i];
  return x.length - y.length;
}

export function exportLedger(text: string, style: { sep: string; currency: string }): string[] {
  const sep = awkUnescape(style.sep);
  const currency = awkUnescape(style.currency);
  const cents = new Map<string, number>();
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  lines.forEach((line, i) => {
    const f = line.split(",");
    if (i === 0 || f.length !== 3) return;
    const amount = awkNumber(f[2]);
    const rounded = Math.trunc(amount * 100 + (awkNegative(f[2], amount) ? -0.5 : 0.5));
    cents.set(f[1], (cents.get(f[1]) ?? 0) + rounded);
  });
  // awk's printf spells non-finite totals "+inf", "-inf" and "-nan"; toFixed would say "Infinity".
  const rows = [...cents].map(([payee, c]) =>
    Number.isFinite(c) ? formatTotal(payee, c, { sep, currency }) : `${payee}${sep}${currency}${Number.isNaN(c) ? "-nan" : c > 0 ? "+inf" : "-inf"}`,
  );
  return [`payee${style.sep}total`, ...rows.sort(byteOrder)];
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const last = argv[argv.length - 1];
  if (last === "--sep" || last === "--currency") {
    console.error(`bin/export.sh: line ${last === "--sep" ? 10 : 11}: $2: unbound variable`);
    process.exit(1);
  }
  const { args, flags: opts } = flags(argv, ["sep", "currency"] as const);
  const file = args[args.length - 1] ?? "";
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
  console.log(exportLedger(text, { sep: opts.sep ?? ",", currency: opts.currency ?? "" }).join("\n"));
}
