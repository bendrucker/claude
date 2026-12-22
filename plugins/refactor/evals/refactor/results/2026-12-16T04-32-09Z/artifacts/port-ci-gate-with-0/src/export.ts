// Total per payee of a ledger CSV, sorted. Port of bin/export.sh.
// Bytes are handled as latin1 so non-UTF-8 input sorts and prints like the awk/sort pipeline did.
import { readFileSync } from "node:fs";
import { flags } from "./args";
import { formatTotal } from "./format";

/** awk's string-to-number: the longest leading numeric prefix, else 0. */
function awkNumber(field: string): number {
  const m = /^[ \t\n\r\f\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(field);
  return m ? Number(m[1]) : 0;
}

const latin1 = (s: string): string => String.fromCharCode(...new TextEncoder().encode(s));

/** The export lines (header first) for the ledger file's contents. */
export function exportLines(text: string, sep = ",", currency = ""): string[] {
  const cents = new Map<string, number>();
  text.split("\n").forEach((line, i) => {
    const fields = line.split(",");
    if (i === 0 || fields.length !== 3) return;
    const amount = awkNumber(fields[2]);
    cents.set(fields[1], (cents.get(fields[1]) ?? 0) + Math.trunc(amount * 100 + (amount < 0 ? -0.5 : 0.5)));
  });
  const rows = [...cents].map(([payee, total]) => formatTotal(payee, total, { sep, currency }));
  return [`payee${sep}total`, ...rows.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))];
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  // The shell script died on a trailing option with no value (unbound $2).
  if (argv[argv.length - 1] === "--sep" || argv[argv.length - 1] === "--currency") {
    console.error(`export: ${argv[argv.length - 1]} needs a value`);
    process.exit(1);
  }
  const { args, flags: opts } = flags(argv, ["sep", "currency"] as const);
  const file = args.length ? args[args.length - 1] : "";
  let text: string;
  try {
    text = readFileSync(file, "latin1");
  } catch (e) {
    // awk skipped a directory with a warning and the script went on with no rows.
    if ((e as { code?: string }).code !== "EISDIR") {
      console.error(`export: cannot read ${file}`);
      process.exit(1);
    }
    console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
    text = "";
  }
  const [header, ...rows] = exportLines(text, opts.sep && latin1(opts.sep), opts.currency && latin1(opts.currency));
  const out = [header, ...rows].map((l) => l + "\n").join("");
  process.stdout.write(Uint8Array.from(out, (c) => c.charCodeAt(0)));
}
