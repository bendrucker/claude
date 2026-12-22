// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

// Data is handled as latin1 so every byte maps to one char and passes through unchanged, as in the shell version.
const out = (line: string) => process.stdout.write(Buffer.from(`${line}\n`, "latin1"));

function report(file: string) {
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  if (statSync(file).isDirectory()) {
    // awk skips a directory operand with a warning and exits 0.
    console.error(`awk: warning: command line argument \`${file}' is a directory: skipped`);
    return;
  }
  const counts = new Map<string, number>();
  for (const line of readFileSync(file, "latin1").split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length < 3) continue;
    counts.set(fields[2], (counts.get(fields[2]) ?? 0) + 1);
  }
  // `sort` under LC_ALL=C orders whole output lines bytewise.
  const lines = [...counts].map(([region, n]) => `${region} ${n}`);
  for (const line of lines.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0))) out(line);
}

function exportShipments(args: string[]) {
  let since: string | undefined;
  if (args[0] === "--since") {
    since = args[1];
    if (!since) {
      console.error("ship: --since needs a date");
      process.exit(64);
    }
  }
  const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
    stderr: "ignore",
    env: { ...process.env, LC_ALL: "C" }, // the shell version exported LC_ALL=C, which carrier inherited
  });
  if (proc.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  out("tracking,status,eta,kg");
  for (const line of proc.stdout.toString("latin1").split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    out(`${tracking},${status},${eta.slice(0, 10)},${kg(grams)}`);
  }
}

// awk's "%.1f" of grams / 1000, where gawk spells non-finite results with a sign: +inf, -inf, +nan, -nan.
function kg(grams: string): string {
  const x = awkNumber(grams) / 1000;
  if (Number.isNaN(x)) return grams[0] === "-" ? "-nan" : "+nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "+inf";
  return printf1(x);
}

// awk string-to-number: longest leading decimal prefix after whitespace, else 0;
// gawk also accepts a signed nan/inf as the whole field.
function awkNumber(s: string): number {
  const magic = /^[+-](nan|inf)$/i.exec(s);
  if (magic) return magic[1].toLowerCase() === "nan" ? NaN : s[0] === "-" ? -Infinity : Infinity;
  const m = /^[ \t\n\f\r\v]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/.exec(s);
  return m ? Number(m[1]) : 0;
}

// C printf("%.1f") of a finite number: rounds the exact binary value, ties to even, keeps -0.
function printf1(x: number): string {
  const neg = x < 0 || Object.is(x, -0);
  const [int, frac] = Math.abs(x).toFixed(100).split(".");
  let n = BigInt(int + frac[0]);
  const rest = frac.slice(1);
  const tie = rest[0] === "5" && /^0*$/.test(rest.slice(1));
  if (rest[0] > "5" || (rest[0] === "5" && !tie) || (tie && n % 2n === 1n)) n += 1n;
  const digits = n.toString().padStart(2, "0");
  return `${neg ? "-" : ""}${digits.slice(0, -1)}.${digits.slice(-1)}`;
}

if (cmd === "report") report(rest[0] || "data/orders.csv");
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
