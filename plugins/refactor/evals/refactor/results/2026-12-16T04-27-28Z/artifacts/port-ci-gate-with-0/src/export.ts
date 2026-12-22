// export <ledger.csv> [--sep S] [--currency C]: total per payee, sorted by payee.
// Port of bin/export.sh, which ran gawk under LC_ALL=C. Everything here works on "byte strings"
// (one char per byte, 0-255) so that non-UTF-8 input, C-locale sorting, and gawk's byte-wise
// escape handling come out exactly as the shell version produced them.
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const WS = " \t\n\v\f\r";

/** Bytes to a byte string, one char per byte. */
function toByteString(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}

function fromByteString(s: string): Uint8Array {
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

/** gawk's processing of a `-v name=value` value: backslash escapes, warning on unknown ones. */
export function awkEscapes(value: string, warn: (message: string) => void): string {
  const SIMPLE: Record<string, string> = { a: "\x07", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", '"': '"' };
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c !== "\\" || i + 1 >= value.length) {
      out += c;
      continue;
    }
    const e = value[++i];
    if (e in SIMPLE) out += SIMPLE[e];
    else if (e >= "0" && e <= "7") {
      let code = 0;
      let n = 0;
      while (n < 3 && i < value.length && value[i] >= "0" && value[i] <= "7") code = code * 8 + Number(value[i++]), n++;
      i--;
      out += String.fromCharCode(code & 0xff);
    } else if (e === "x") {
      const hex = /^[0-9a-fA-F]{1,2}/.exec(value.slice(i + 1));
      if (hex) {
        out += String.fromCharCode(parseInt(hex[0], 16));
        i += hex[0].length;
      } else {
        warn("no hex digits in `\\x' escape sequence");
        out += "x";
      }
    } else {
      warn(`escape sequence \`\\${e}' treated as plain \`${e}'`);
      out += e;
    }
  }
  return out;
}

/** An amount field as gawk reads it, with the sign of a NaN kept separately since JS drops it. */
interface Amount {
  value: number;
  nanNegative: boolean;
}

/** gawk's `int($3 * 100 + ($3 < 0 ? -0.5 : 0.5))` for one field. */
export function amountCents(field: string): Amount {
  let start = 0;
  let end = field.length;
  while (start < end && WS.includes(field[start])) start++;
  while (end > start && WS.includes(field[end - 1])) end--;
  const trimmed = field.slice(start, end);
  // gawk accepts exactly +inf, -inf, +nan, -nan (any case) as numbers; bare inf/nan read as 0.
  const magic = /^([+-])(inf|nan)$/i.exec(trimmed);
  if (magic) {
    const negative = magic[1] === "-";
    if (magic[2].toLowerCase() === "nan") return { value: Number.NaN, nanNegative: negative };
    return { value: negative ? -Infinity : Infinity, nanNegative: false };
  }
  // Otherwise the leading decimal number counts; gawk rejects hex and leading letters.
  const prefix = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(trimmed);
  const value = prefix ? Number(prefix[0]) : 0;
  // A field that is entirely a number compares numerically; anything else compares as a string to "0".
  const numeric = prefix !== null && prefix[0].length === trimmed.length;
  const negative = numeric ? value < 0 : field < "0";
  return { value: Math.trunc(value * 100 + (negative ? -0.5 : 0.5)), nanNegative: false };
}

/** printf "%.2f": exact value of the double, rounded half to even, as glibc prints it. */
export function fixed2(x: number, nanNegative = false): string {
  if (Number.isNaN(x)) return nanNegative ? "-nan" : "+nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "+inf";
  const sign = x < 0 || Object.is(x, -0) ? "-" : "";
  let m = Math.abs(x);
  let k = 0;
  while (!Number.isInteger(m)) (m *= 2), k++;
  const scaled = BigInt(m) * 100n;
  const divisor = 1n << BigInt(k);
  let q = scaled / divisor;
  const r2 = (scaled % divisor) * 2n;
  if (r2 > divisor || (r2 === divisor && q % 2n === 1n)) q++;
  const digits = q.toString().padStart(3, "0");
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** The rows bin/export.sh printed after its header, given the ledger as a byte string. */
export function exportRows(ledger: string, sep: string, currency: string): string {
  const totals = new Map<string, Amount>();
  const records = ledger.split("\n");
  if (records[records.length - 1] === "") records.pop();
  records.forEach((record, i) => {
    const fields = record.split(",");
    if (i === 0 || record === "" || fields.length !== 3) return;
    const cents = amountCents(fields[2]);
    const total = totals.get(fields[1]) ?? { value: 0, nanNegative: false };
    // x86 addition keeps the NaN of the left operand first, then the right; inf + -inf gives -nan.
    const sum = total.value + cents.value;
    const nanNegative = Number.isNaN(total.value) ? total.nanNegative : Number.isNaN(cents.value) ? cents.nanNegative : true;
    totals.set(fields[1], { value: sum, nanNegative });
  });
  let text = "";
  for (const [payee, total] of totals) text += `${payee}${sep}${currency}${fixed2(total.value / 100, total.nanNegative)}\n`;
  // `sort` under LC_ALL=C orders physical lines bytewise, and a separator may itself hold a newline.
  const lines = text.split("\n").slice(0, -1).sort();
  return lines.map((line) => `${line}\n`).join("");
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  let file = "";
  let sep = ",";
  let currency = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--sep" || argv[i] === "--currency") {
      if (i + 1 >= argv.length) {
        console.error("export: $2: unbound variable");
        process.exit(1);
      }
      if (argv[i] === "--sep") sep = argv[++i];
      else currency = argv[++i];
    } else file = argv[i];
  }
  let readable = file !== "";
  try {
    if (readable) accessSync(file, constants.R_OK);
  } catch {
    readable = false;
  }
  if (!readable) {
    console.error(`export: cannot read ${file}`);
    process.exit(1);
  }
  const bytes = (s: string) => toByteString(new TextEncoder().encode(s));
  const stderr: string[] = [];
  const warn = (message: string) => stderr.push(`awk: warning: ${message}\n`);
  process.stdout.write(fromByteString(`payee${bytes(sep)}total\n`));
  const awkSep = awkEscapes(bytes(sep), warn);
  const awkCurrency = awkEscapes(bytes(currency), warn);
  let rows = "";
  if (statSync(file).isDirectory()) warn(`command line argument \`${bytes(file)}' is a directory: skipped`);
  else rows = exportRows(toByteString(readFileSync(file)), awkSep, awkCurrency);
  if (stderr.length) process.stderr.write(fromByteString(stderr.join("")));
  process.stdout.write(fromByteString(rows));
}
