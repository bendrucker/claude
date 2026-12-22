// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

function report(file = "data/orders.csv") {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  const counts = new Map<string, number>();
  for (const line of text.split("\n").slice(1)) {
    const fields = line.split(",");
    if (fields.length < 3) continue;
    counts.set(fields[2], (counts.get(fields[2]) ?? 0) + 1);
  }
  for (const region of [...counts.keys()].toSorted()) console.log(`${region} ${counts.get(region)}`);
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
  const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], { stderr: "ignore" });
  if (proc.exitCode !== 0) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  console.log("tracking,status,eta,kg");
  for (const line of proc.stdout.toString().split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    console.log(`${tracking},${status},${eta.slice(0, 10)},${formatKg(grams)}`);
  }
}

// gawk string-to-number: signed inf/nan are special, otherwise the longest leading decimal
// number (strtod-style, no hex), else 0.
function awkNumber(s: string): number {
  const special = /^\s*([-+])(inf|nan)/i.exec(s);
  if (special) return special[2].toLowerCase() === "inf" ? (special[1] === "-" ? -Infinity : Infinity) : NaN;
  const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s);
  return m ? Number(m[0].trim()) : 0;
}

// Matches C printf("%.1f", grams / 1000): exact binary ties round half to even, which
// Number#toFixed does not do, and -0 keeps its sign.
function formatKg(grams: string): string {
  const v = awkNumber(grams) / 1000;
  if (Number.isNaN(v)) return /^\s*-/.test(grams) ? "-nan" : "+nan";
  if (!Number.isFinite(v)) return v > 0 ? "+inf" : "-inf";
  const neg = v < 0 || Object.is(v, -0);
  const a = Math.abs(v);
  const t = a * 20;
  let s: string;
  if (Number.isInteger(t) && t % 2 === 1 && t % 5 === 0 && t / 20 === a) {
    const lo = (t - 1) / 2;
    s = ((lo % 2 === 0 ? lo : lo + 1) / 10).toFixed(1);
  } else s = a >= 1e21 ? `${BigInt(a)}.0` : a.toFixed(1); // toFixed goes exponential at 1e21
  return (neg ? "-" : "") + s;
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
