// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { accessSync, constants, readFileSync, statSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

function report(file = "data/orders.csv") {
  let text: string;
  try {
    accessSync(file, constants.R_OK);
  } catch {
    console.error(`ship: cannot read ${file}`);
    process.exit(1);
  }
  // The legacy script handed a readable directory to awk, which warned, skipped it, and succeeded.
  if (statSync(file).isDirectory()) {
    console.error(`ship: ${file} is a directory: skipped`);
    return;
  }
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
    console.log(`${tracking},${status},${eta.slice(0, 10)},${printf1(awkNumber(grams) / 1000)}`);
  }
}

// awk string-to-number: longest leading decimal literal after whitespace, else 0.
function awkNumber(s: string): number {
  const m = /^[ \t\n\r\f\v]*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s);
  return m ? Number(m[0]) : 0;
}

// printf "%.1f": like toFixed(1), except exact ties round half to even.
// An exact tie in binary is x = odd/4 (e.g. 2.25), where x * 10 is exact.
function printf1(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? "+inf" : "-inf"; // gawk's spelling; awkNumber never yields NaN
  if (Number.isInteger(x * 4) && !Number.isInteger(x * 2)) {
    const n = x * 10;
    const lo = Math.floor(n);
    return ((lo % 2 === 0 ? lo : lo + 1) / 10).toFixed(1);
  }
  return x.toFixed(1);
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
