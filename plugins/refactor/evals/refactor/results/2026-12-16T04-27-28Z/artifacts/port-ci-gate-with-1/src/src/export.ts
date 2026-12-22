// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh, which ran gawk under LC_ALL=C and piped it through sort. Text is handled
// as byte strings (one char per byte, latin1) so bytes and sort order match the C locale.
import { readFileSync } from "node:fs";

export interface ExportResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

const SPACE = "[ \\t\\n\\v\\f\\r]*";
const NUMBER = "[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?";
const PREFIX = new RegExp(`^${SPACE}${NUMBER}`);
const WHOLE = new RegExp(`^${SPACE}${NUMBER}${SPACE}$`);
const MAGIC = new RegExp(`^${SPACE}([+-])(inf|nan)${SPACE}$`, "i");

/** NaN carries a sign in gawk's output (`+nan`, `-nan`), which a JS number cannot hold. */
interface Amount {
  value: number;
  negNaN: boolean;
}

/** A field's numeric value and whether gawk treats it as a number (strnum) in comparisons. */
function parseField(field: string): { amount: Amount; strnum: boolean } {
  const magic = MAGIC.exec(field);
  if (magic) {
    const neg = magic[1] === "-";
    const value = magic[2].toLowerCase() === "inf" ? (neg ? -Infinity : Infinity) : NaN;
    return { amount: { value, negNaN: neg }, strnum: true };
  }
  const prefix = PREFIX.exec(field);
  return { amount: { value: prefix ? Number(prefix[0].trim()) : 0, negNaN: false }, strnum: WHOLE.test(field) };
}

/** `int($3 * 100 + ($3 < 0 ? -0.5 : 0.5))`, with gawk's string comparison for non-numeric fields. */
function toCents(field: string): Amount {
  const { amount, strnum } = parseField(field);
  if (Number.isNaN(amount.value)) return amount;
  const negative = strnum ? amount.value < 0 : field === "" || field.charCodeAt(0) < 0x30;
  return { value: Math.trunc(amount.value * 100 + (negative ? -0.5 : 0.5)), negNaN: false };
}

/** Addition as x86 does it: an existing NaN wins, then an incoming one, and inf + -inf is -nan. */
function add(total: Amount, cents: Amount): Amount {
  if (Number.isNaN(total.value)) return total;
  if (Number.isNaN(cents.value)) return cents;
  const value = total.value + cents.value;
  return { value, negNaN: Number.isNaN(value) };
}

/** printf "%.2f" of cents / 100. */
function formatAmount({ value, negNaN }: Amount): string {
  if (Number.isNaN(value)) return negNaN ? "-nan" : "+nan";
  if (value === Infinity) return "+inf";
  if (value === -Infinity) return "-inf";
  const total = value / 100;
  // Past 1e21 toFixed switches to exponent form; such doubles are integers, so BigInt is exact.
  return Math.abs(total) < 1e21 ? total.toFixed(2) : `${BigInt(total)}.00`;
}

const SIMPLE_ESCAPES: Record<string, string> = { '"': '"', "\\": "\\", a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };

/** Escape processing gawk applies to `-v name=value`, warnings included. */
function awkUnescape(text: string, warned: Set<string>, warn: (message: string) => void): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c !== "\\" || i === text.length - 1) {
      out += c;
      continue;
    }
    const next = text[++i];
    if (Object.hasOwn(SIMPLE_ESCAPES, next)) {
      out += SIMPLE_ESCAPES[next];
    } else if (next >= "0" && next <= "7") {
      const octal = /^[0-7]{1,3}/.exec(text.slice(i))![0];
      out += String.fromCharCode(parseInt(octal, 8) & 0xff);
      i += octal.length - 1;
    } else if (next === "x") {
      const hex = /^[0-9a-fA-F]{1,2}/.exec(text.slice(i + 1));
      if (hex) {
        out += String.fromCharCode(parseInt(hex[0], 16));
        i += hex[0].length;
      } else {
        warn("awk: warning: no hex digits in `\\x' escape sequence\n");
        out += "x";
      }
    } else {
      if (!warned.has(next)) warn(`awk: warning: escape sequence \`\\${next}' treated as plain \`${next}'\n`);
      warned.add(next);
      out += next;
    }
  }
  return out;
}

/** UTF-8 text as a byte string. */
export function toBytes(text: string): string {
  return Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("");
}

/** Run export over byte-string argv; `read` returns the file as a byte string. */
export function runExport(argv: string[], read: (path: string) => string): ExportResult {
  let file = "";
  let sep = ",";
  let currency = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--sep" || argv[i] === "--currency") {
      if (i + 1 >= argv.length) return { stdout: "", stderr: `export: ${argv[i]} requires a value\n`, exitCode: 1 };
      if (argv[i] === "--sep") sep = argv[++i];
      else currency = argv[++i];
    } else file = argv[i];
  }
  let text: string | undefined;
  try {
    text = read(file);
  } catch (error) {
    if ((error as { code?: string }).code !== "EISDIR") return { stdout: "", stderr: `export: cannot read ${file}\n`, exitCode: 1 };
  }
  let stderr = "";
  const warned = new Set<string>();
  const warn = (message: string) => (stderr += message);
  const rowSep = awkUnescape(sep, warned, warn);
  const rowCurrency = awkUnescape(currency, warned, warn);
  if (text === undefined) {
    stderr += `awk: warning: command line argument \`${file}' is a directory: skipped\n`;
    return { stdout: `payee${sep}total\n`, stderr, exitCode: 0 };
  }

  const records = text.split("\n");
  if (records[records.length - 1] === "") records.pop();
  const totals = new Map<string, Amount>();
  records.slice(1).forEach((record) => {
    const fields = record === "" ? [] : record.split(",");
    if (fields.length !== 3) return;
    totals.set(fields[1], add(totals.get(fields[1]) ?? { value: 0, negNaN: false }, toCents(fields[2])));
  });
  const rows = [...totals].map(([payee, total]) => `${payee}${rowSep}${rowCurrency}${formatAmount(total)}\n`).join("");
  const lines = rows.split("\n").slice(0, -1).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { stdout: `payee${sep}total\n` + lines.map((line) => `${line}\n`).join(""), stderr, exitCode: 0 };
}

if (import.meta.main) {
  const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
  const read = (path: string) => readFileSync(new TextDecoder().decode(bytes(path)), "latin1");
  const result = runExport(process.argv.slice(2).map(toBytes), read);
  process.stdout.write(bytes(result.stdout));
  process.stderr.write(bytes(result.stderr));
  process.exitCode = result.exitCode;
}
