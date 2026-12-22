// ship report [orders.csv]      orders per region
// ship export [--since DATE]    open carrier shipments as CSV, weights in kg
import { readFileSync } from "node:fs";

const [cmd, ...rest] = process.argv.slice(2);

function report(arg?: string) {
  const file = arg || "data/orders.csv"; // an empty argument also means the default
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

// Grams (awk-style: leading number, else 0) as kg with one decimal. Exact ties round to even like
// printf "%.1f"; toFixed rounds them up. Only fractions .25 and .75 are exact ties, and .75 goes up.
function formatKg(grams: string): string {
  const kg = (Number.parseFloat(grams) || 0) / 1000;
  return (Math.abs(kg) % 1 === 0.25 ? Math.trunc(kg * 10) / 10 : kg).toFixed(1);
}

function listShipments(since?: string): string | undefined {
  try {
    const proc = Bun.spawnSync(["carrier", "list", "--format", "tsv", ...(since ? ["--since", since] : [])], {
      stdin: "inherit",
      stderr: "ignore",
      env: { ...process.env, LC_ALL: "C" },
    });
    return proc.exitCode === 0 ? proc.stdout.toString() : undefined;
  } catch {
    return undefined; // carrier is not installed or not executable
  }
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
  const rows = listShipments(since);
  if (rows === undefined) {
    console.error("ship: carrier failed");
    process.exit(3);
  }
  console.log("tracking,status,eta,kg");
  for (const line of rows.split("\n")) {
    const [tracking, status, eta, grams, ...extra] = line.split("\t");
    if (grams === undefined || extra.length || status === "cancelled") continue;
    console.log(`${tracking},${status},${eta.slice(0, 10)},${formatKg(grams)}`);
  }
}

if (cmd === "report") report(rest[0]);
else if (cmd === "export") exportShipments(rest);
else {
  console.error("usage: ship report [file] | ship export [--since DATE]");
  process.exit(64);
}
